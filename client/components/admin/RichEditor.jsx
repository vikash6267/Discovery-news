"use client";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";
import "react-quill/dist/quill.snow.css";
import { uploadEach, uploadVideos } from "@/lib/admin";
import { ytId } from "@/lib/youtube";
import { FB_RATIOS, isFacebookUrl, extractFacebookHref, buildFacebookIframeHtml, normalizeFacebookIframeHtml } from "@/lib/facebook";
import { Btn, inputCls } from "./ui";
import MediaLibrary from "./MediaLibrary";

// alignment like WordPress: none / left (text wraps) / centre / right (text wraps)
const LAYOUTS = [
  ["", "कोई नहीं", "▭"],
  ["img-left", "बाएँ (टेक्स्ट साथ में)", "⇤"],
  ["img-center", "बीच में", "↔"],
  ["img-right", "दाएँ (टेक्स्ट साथ में)", "⇥"],
];
const SIZES = [25, 33, 50, 75, 100];
const clampSize = (n) => Math.max(10, Math.min(100, Math.round(Number(n) || 100)));
// a floating photo at full width makes no sense: pick a sensible width when the alignment changes
const sizeFor = (layout, size) => (layout && (!size || size >= 100) ? (layout === "img-center" ? 60 : 50) : size || 100);

/* ---------- Quill: a photo with caption = <figure class><img alt><figcaption></figure> ---------- */
let registered = false;
let QuillDelta = null;
function registerFormats(Quill) {
  if (registered) return;
  registered = true;
  QuillDelta = Quill.import("delta");
  // align / colours as inline styles (not ql-* classes) so they survive on the website
  Quill.register(Quill.import("attributors/style/align"), true);
  Quill.register(Quill.import("attributors/style/color"), true);
  Quill.register(Quill.import("attributors/style/background"), true);
  const BlockEmbed = Quill.import("blots/block/embed");
  class FigureBlot extends BlockEmbed {
    static create(v) {
      const node = super.create();
      node.setAttribute("contenteditable", "false");
      if (LAYOUTS.some(([c]) => c && c === v.layout)) node.setAttribute("class", v.layout);
      const size = clampSize(v.size);
      if (size < 100) node.style.setProperty("--w", `${size}%`); // width of the photo, % of the text column
      const img = document.createElement("img");
      img.setAttribute("src", v.src);
      img.setAttribute("alt", v.alt || "");
      if (v.width) img.setAttribute("width", v.width);
      if (v.height) img.setAttribute("height", v.height);
      if (v.link) {
        // "Link to": the photo opens a page / the full photo (like WordPress)
        const a = document.createElement("a");
        a.setAttribute("href", v.link);
        a.appendChild(img);
        node.appendChild(a);
      } else node.appendChild(img);
      if (v.caption) {
        const cap = document.createElement("figcaption");
        cap.textContent = v.caption;
        node.appendChild(cap);
      }
      return node;
    }
    static value(node) {
      const img = node.querySelector("img");
      if (!img) return null;
      return {
        src: img.getAttribute("src"),
        alt: img.getAttribute("alt") || "",
        link: node.querySelector("a")?.getAttribute("href") || "",
        width: img.getAttribute("width") || "",
        height: img.getAttribute("height") || "",
        caption: node.querySelector("figcaption")?.textContent || "",
        layout: node.getAttribute("class") || "",
        size: parseInt(node.style.getPropertyValue("--w"), 10) || 100,
      };
    }
  }
  FigureBlot.blotName = "figure";
  FigureBlot.tagName = "FIGURE";
  Quill.register(FigureBlot, true);

  // Direct uploaded video (<video controls playsinline preload="metadata" src="...">)
  class NativeVideoBlot extends BlockEmbed {
    static create(v) {
      const node = super.create();
      const src = typeof v === "string" ? v : v?.src || "";
      node.setAttribute("src", src);
      node.setAttribute("controls", "true");
      node.setAttribute("playsinline", "true");
      node.setAttribute("preload", "metadata");
      node.setAttribute("style", "width:100%;max-height:520px;border-radius:12px;margin:12px 0;background:#000;");
      return node;
    }
    static value(node) {
      return node.getAttribute("src") || "";
    }
  }
  NativeVideoBlot.blotName = "nativeVideo";
  NativeVideoBlot.tagName = "VIDEO";
  Quill.register(NativeVideoBlot, true);

  // Social embeds (Twitter/X, Instagram, Facebook) preserved inside Quill without stripping classes/attributes
  class SocialEmbedBlot extends BlockEmbed {
    static create(html) {
      const node = super.create();
      node.setAttribute("contenteditable", "false");
      let content = typeof html === "string" ? html : "";
      if (/facebook\.com\/plugins\//i.test(content) && !/aspect-ratio:/i.test(content)) {
        content = normalizeFacebookIframeHtml(content);
      }
      node.innerHTML = content;
      return node;
    }
    static value(node) {
      return node.innerHTML;
    }
  }
  SocialEmbedBlot.blotName = "socialEmbed";
  SocialEmbedBlot.tagName = "DIV";
  SocialEmbedBlot.className = "ql-social-embed";
  Quill.register(SocialEmbedBlot, true);
}

const ReactQuill = dynamic(
  async () => {
    const { default: RQ } = await import("react-quill");
    registerFormats(RQ.Quill);
    const Comp = ({ forwardedRef, ...props }) => <RQ ref={forwardedRef} {...props} />;
    Comp.displayName = "ReactQuillWithRef";
    return Comp;
  },
  { ssr: false, loading: () => <p className="p-4 text-gray-500">एडिटर लोड हो रहा है…</p> }
);

const words = (html = "") => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").trim().split(/\s+/).filter(Boolean).length;

/**
 * The story editor (WordPress-like):
 *  - toolbar: headings, bold/italic/underline/strike, colour, lists, align, quote, link, photo, YouTube, clear
 *  - 🖼 photo button: upload (many at once), pick one of the story photos, or paste a link; caption + alt + layout
 *  - photos pasted or dropped into the text are uploaded to S3 automatically
 *  - click a photo inside the text to select it: drag its handles to resize, toolbar for align / size / caption / delete
 *  - double-click a photo to change its caption / alt text
 */
const RichEditor = forwardRef(function RichEditor({ value, onChange, storyPhotos = [], title = "", onGallery, onFeatured }, ref) {
  const rq = useRef(null);
  const at = useRef(0); // where the next photo / video goes
  const [dlg, setDlg] = useState(null); // photo dialog: { edit: index|null, v: {src, alt, caption, layout, width, height} }
  const [video, setVideo] = useState(null); // video dialog: url string
  const [media, setMedia] = useState(false); // WordPress-style "Add Media" window
  const [code, setCode] = useState(false); // Visual / Code (HTML) tab
  const [busy, setBusy] = useState("");
  const wrap = useRef(null);
  const selNode = useRef(null); // the <figure> or video/social embed currently selected
  const [box, setBox] = useState(null); // { kind: "figure"|"embed", top, left, width, height, ... }
  const [embedBtns, setEmbedBtns] = useState([]); // quick delete buttons for every video/social embed in the editor
  const [dragPct, setDragPct] = useState(null);

  const quill = () => rq.current?.getEditor?.();
  const remember = () => {
    const q = quill();
    const sel = q?.getSelection(true);
    at.current = sel ? sel.index : q ? q.getLength() : 0;
  };

  const insertFigure = useCallback((v, index = at.current) => {
    const q = quill();
    if (!q) return;
    q.insertEmbed(index, "figure", v, "user");
    q.setSelection(index + 1, 0, "silent");
    at.current = index + 1;
  }, []);

  const uploadAndInsert = useCallback(
    async (files) => {
      const list = [...files].filter((f) => f.type.startsWith("image/"));
      if (!list.length) return;
      setBusy(`फोटो अपलोड हो रही है… 0/${list.length}`);
      const { images, failed } = await uploadEach(list, (d, t) => setBusy(`फोटो अपलोड हो रही है… ${d}/${t}`));
      setBusy("");
      images.forEach((im) => insertFigure({ src: im.url, alt: "", caption: "", layout: "", width: im.width || "", height: im.height || "" }));
      if (failed.length) toast.error(`अपलोड नहीं हुई: ${failed[0]}`);
      return images;
    },
    [insertFigure]
  );

  // ---------- selected photo or embed (click = select, handles = resize photo, toolbar = ratio / play / delete) ----------
  const measure = useCallback(() => {
    const node = selNode.current;
    if (!node || !node.isConnected || !wrap.current) {
      selNode.current = null;
      return setBox(null);
    }
    const w = wrap.current.getBoundingClientRect();
    const isFig = node.tagName === "FIGURE";
    const r = (isFig ? node.querySelector("img") || node : node).getBoundingClientRect();
    const Q = quill()?.constructor;
    const blot = Q?.find(node);
    if (isFig) {
      setBox({ kind: "figure", top: r.top - w.top, left: r.left - w.left, width: r.width, height: r.height, v: blot ? blot.constructor.value(node) : null });
      return;
    }
    const html = node.tagName === "IFRAME" ? node.outerHTML : node.innerHTML || "";
    const fbHref = /facebook\.com\/plugins\//i.test(html) ? extractFacebookHref(html) : "";
    const hasIframe = node.tagName === "IFRAME" || Boolean(node.querySelector("iframe"));
    setBox({
      kind: "embed",
      top: r.top - w.top,
      left: r.left - w.left,
      width: r.width,
      height: r.height,
      fbHref,
      hasIframe,
      playing: node.classList.contains("is-playing"),
    });
  }, []);

  const measureEmbeds = useCallback(() => {
    const root = quill()?.root;
    if (!root || !wrap.current || code) {
      setEmbedBtns((prev) => (prev.length ? [] : prev));
      return;
    }
    const w = wrap.current.getBoundingClientRect();
    const nodes = [...root.querySelectorAll(".ql-social-embed, iframe.ql-video, video")];
    const next = nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return { node, top: r.top - w.top, left: r.left - w.left, width: r.width };
    });
    setEmbedBtns((prev) =>
      prev.length === next.length &&
      prev.every((p, i) => p.node === next[i].node && Math.abs(p.top - next[i].top) < 1 && Math.abs(p.left - next[i].left) < 1 && Math.abs(p.width - next[i].width) < 1)
        ? prev
        : next
    );
  }, [code]);

  const select = useCallback((node) => {
    if (selNode.current && selNode.current !== node) selNode.current.classList.remove("is-playing");
    selNode.current = node;
    measure();
  }, [measure]);

  // replace the selected photo with changed settings, keep it selected
  const updateFig = useCallback((patch) => {
    const q = quill();
    const node = selNode.current;
    const blot = node && q?.constructor.find(node);
    if (!blot) return;
    const index = q.getIndex(blot);
    const v = { ...blot.constructor.value(node), ...patch };
    q.deleteText(index, 1, "user");
    q.insertEmbed(index, "figure", v, "user"); // (no setSelection here: it would scroll the page)
    const [line] = q.getLine(index);
    select(line?.domNode?.tagName === "FIGURE" ? line.domNode : null);
  }, [select]);

  const updateFbRatio = useCallback((ratio) => {
    const q = quill();
    const node = selNode.current;
    const blot = node && q?.constructor.find(node);
    if (!blot) return;
    const raw = node.tagName === "IFRAME" ? node.outerHTML : node.innerHTML || "";
    const href = extractFacebookHref(raw);
    if (!href) return;
    const isPost = /plugins\/post\.php/i.test(raw);
    const index = q.getIndex(blot);
    const html = buildFacebookIframeHtml(href, { ratio, isVideo: !isPost });
    q.deleteText(index, 1, "user");
    q.insertEmbed(index, "socialEmbed", html, "user");
    const [line] = q.getLine(index);
    select(line?.domNode?.classList?.contains("ql-social-embed") ? line.domNode : null);
  }, [select]);

  const toggleEmbedPlay = useCallback(() => {
    const node = selNode.current;
    if (!node) return;
    node.classList.toggle("is-playing");
    measure();
  }, [measure]);

  const deleteNode = useCallback((node) => {
    const q = quill();
    const blot = node && q?.constructor.find(node);
    if (blot) q.deleteText(q.getIndex(blot), 1, "user");
    if (selNode.current === node) select(null);
    requestAnimationFrame(measureEmbeds);
  }, [select, measureEmbeds]);

  const deleteSelected = useCallback(() => {
    deleteNode(selNode.current);
  }, [deleteNode]);

  const openFigDialog = useCallback(() => {
    const q = quill();
    const node = selNode.current;
    const blot = node && q?.constructor.find(node);
    if (!blot) return;
    setDlg({ edit: q.getIndex(blot), v: blot.constructor.value(node) });
    select(null);
  }, [select]);

  // drag a handle: side = "l" or "r"
  const startResize = (side) => (e) => {
    const node = selNode.current;
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    const col = node.parentElement; // the text column (.ql-editor)
    const cs = getComputedStyle(col);
    const colW = col.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const startW = node.getBoundingClientRect().width;
    const startX = e.clientX;
    const centred = node.classList.contains("img-center");
    let pct = Math.round((startW / colW) * 100);
    const move = (ev) => {
      let dx = ev.clientX - startX;
      if (side === "l") dx = -dx;
      if (centred) dx *= 2; // a centred photo grows on both sides
      pct = clampSize(((startW + dx) / colW) * 100);
      node.style.setProperty("--w", `${pct}%`);
      setDragPct(pct);
      measure();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDragPct(null);
      updateFig({ size: pct });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // keep the frame on the selected photo/embed while the text changes / the window resizes; Delete removes, Esc deselects
  useEffect(() => {
    if (!box) return;
    const q = quill();
    const onChange = () => requestAnimationFrame(measure);
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
      if (e.key === "Escape") select(null);
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelected();
      }
    };
    const onDown = (e) => {
      if (!wrap.current?.contains(e.target)) select(null);
    };
    q?.on("editor-change", onChange);
    window.addEventListener("resize", onChange);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      q?.off("editor-change", onChange);
      window.removeEventListener("resize", onChange);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [box, measure, select, deleteSelected]);

  // parent (photo manager) can drop a story photo into the text
  useImperativeHandle(ref, () => ({
    insertImage(im) {
      const q = quill();
      if (!q) return;
      const sel = q.getSelection();
      insertFigure({ src: im.url, alt: im.alt || "", caption: im.caption || "", layout: "", width: im.width || "", height: im.height || "" }, sel ? sel.index : at.current || q.getLength() - 1);
      toast.success("फोटो खबर में जुड़ गई (कर्सर की जगह)");
    },
  }));

  // keep quick delete buttons aligned with all videos / social embeds inside the editor
  useEffect(() => {
    const id = requestAnimationFrame(measureEmbeds);
    return () => cancelAnimationFrame(id);
  }, [value, code, measureEmbeds]);

  // paste / drop photos straight into the text + auto-embed pasted social/video links + click photo/video to select/delete
  useEffect(() => {
    let root = null;
    let qInst = null;
    let tries = 0;
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        e.stopPropagation();
        remember();
        uploadAndInsert(files);
        return;
      }
      // WordPress-like auto-embed when pasting a YouTube / Twitter / Instagram / Facebook URL or embed code
      const text = (e.clipboardData?.getData("text/plain") || "").trim();
      const htmlClip = (e.clipboardData?.getData("text/html") || "").trim();
      const candidate = (/<blockquote[\s>]|<iframe[\s>]|fb-video|fb-post/i.test(text) ? text : "") || (/twitter-tweet|instagram-media|fb-video|fb-post/i.test(htmlClip) ? htmlClip : "") || text;
      const parsed = (candidate && !/\n.*\n/.test(candidate)) || /<blockquote|<iframe|fb-video|fb-post/i.test(candidate) ? parseSocialOrVideo(candidate) : null;
      if (parsed) {
        e.preventDefault();
        e.stopPropagation();
        remember();
        const q = quill();
        q?.insertEmbed(at.current, parsed.type, parsed.value, "user");
        q?.setSelection(at.current + 1, 0, "silent");
        at.current += 1;
        toast.success("लिंक / इंबेड अपने आप जुड़ गया");
      }
    };
    const onDrop = (e) => {
      const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      const q = quill();
      const pos = document.caretRangeFromPoint?.(e.clientX, e.clientY);
      const blot = pos && q?.constructor.find(pos.startContainer, true);
      at.current = blot && q ? q.getIndex(blot) + (pos.startOffset || 0) : q?.getLength() || 0;
      uploadAndInsert(files);
    };
    // click a photo or video/social embed = select it (frame + toolbar + delete); double-click photo = caption / alt dialog
    const onClick = (e) => {
      const target = e.target.closest?.("figure, .ql-social-embed, iframe.ql-video, video");
      select(target || null);
      if (target?.tagName === "FIGURE") {
        const img = target.querySelector("img");
        if (img && !img.complete) img.addEventListener("load", measure, { once: true });
      }
    };
    const onDbl = (e) => {
      const fig = e.target.closest?.("figure");
      if (!fig) return;
      select(fig);
      openFigDialog();
    };
    const onEditorChange = () => requestAnimationFrame(measureEmbeds);
    const attach = () => {
      qInst = quill();
      root = qInst?.root;
      if (!root) {
        if (tries++ < 50) timer = setTimeout(attach, 100);
        return;
      }
      root.addEventListener("paste", onPaste, true);
      root.addEventListener("drop", onDrop, true);
      root.addEventListener("click", onClick);
      root.addEventListener("dblclick", onDbl);
      qInst.on("editor-change", onEditorChange);
      window.addEventListener("resize", onEditorChange);
      onEditorChange();
    };
    let timer = setTimeout(attach, 0);
    return () => {
      clearTimeout(timer);
      if (root) {
        root.removeEventListener("paste", onPaste, true);
        root.removeEventListener("drop", onDrop, true);
        root.removeEventListener("click", onClick);
        root.removeEventListener("dblclick", onDbl);
      }
      qInst?.off("editor-change", onEditorChange);
      window.removeEventListener("resize", onEditorChange);
    };
  }, [uploadAndInsert, select, measure, measureEmbeds, openFigDialog]);

  const modules = useMemo(
    () => ({
      toolbar: {
        container: [
          [{ header: [2, 3, 4, false] }],
          ["bold", "italic", "underline", "strike"],
          [{ color: [] }, { background: [] }],
          [{ list: "ordered" }, { list: "bullet" }, { align: [] }],
          ["blockquote", "link"],
          ["image", "video"],
          ["clean"],
        ],
        handlers: {
          image: () => {
            remember();
            setMedia(true);
          },
          video: () => {
            remember();
            setVideo("");
          },
        },
      },
      clipboard: {
        matchVisual: false,
        matchers: [
          [
            "IFRAME",
            (node, delta) => {
              const src = node.getAttribute("src") || "";
              if (!QuillDelta) return delta;
              if (/facebook\.com\/plugins\/|instagram\.com\//i.test(src)) {
                const html = /facebook\.com\/plugins\//i.test(src) ? normalizeFacebookIframeHtml(node.outerHTML) : node.outerHTML;
                return new QuillDelta().insert({ socialEmbed: html });
              }
              return delta;
            },
          ],
        ],
      },
      history: { delay: 800, maxStack: 200, userOnly: true },
    }),
    []
  );

  // result of the "Add Media" window
  const mediaDone = (items, set, mode) => {
    setMedia(false);
    if (mode === "featured") return onFeatured?.(items[0]);
    if (mode === "gallery") return onGallery?.(items);
    items.forEach((im) =>
      insertFigure({
        src: im.url,
        alt: im.alt || "",
        caption: im.caption || "",
        layout: set.layout,
        size: set.size,
        link: set.link === "file" ? im.url : set.link,
        width: im.width || "",
        height: im.height || "",
      })
    );
    if (items.length) toast.success(items.length > 1 ? `${items.length} फोटो खबर में जुड़ गईं` : "फोटो खबर में जुड़ गई");
  };

  const saveFigure = () => {
    const v = { ...dlg.v, size: clampSize(dlg.v.size), link: (dlg.v.link || "").trim() };
    if (!v.src) return toast.error("पहले फोटो चुनें");
    if (v.link && !/^https?:\/\//.test(v.link)) return toast.error("लिंक https:// से शुरू होना चाहिए");
    const q = quill();
    if (dlg.edit !== null) {
      q.deleteText(dlg.edit, 1, "user");
      insertFigure(v, dlg.edit);
    } else insertFigure(v);
    setDlg(null);
  };
  const removeFigure = () => {
    quill()?.deleteText(dlg.edit, 1, "user");
    setDlg(null);
  };

  const parseSocialOrVideo = (raw = "") => {
    const s = raw.trim();
    if (!s) return null;
    // 1. YouTube link
    const yid = ytId(s);
    if (yid) {
      const vertical = /\/shorts\//i.test(s) ? "&vertical=1" : "";
      return { type: "video", value: `https://www.youtube-nocookie.com/embed/${yid}?rel=0${vertical}` };
    }
    // 2. Direct MP4 / WebM / MOV link
    if (/^https?:\/\/\S+\.(mp4|webm|mov|m4v)(\?\S*)?$/i.test(s)) {
      return { type: "nativeVideo", value: s };
    }
    // 3. Twitter / X URL -> official twitter-tweet blockquote
    const tw = s.match(/^https?:\/\/(?:www\.|mobile\.)?(?:twitter\.com|x\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
    if (tw) {
      return { type: "socialEmbed", value: `<blockquote class="twitter-tweet"><a href="https://twitter.com/${tw[1]}/status/${tw[2]}">https://twitter.com/${tw[1]}/status/${tw[2]}</a></blockquote>` };
    }
    // 4. Instagram post / reel / tv URL -> official instagram-media blockquote
    const ig = s.match(/^https?:\/\/(?:www\.)?instagram\.com\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
    if (ig) {
      const kind = ig[1].toLowerCase() === "reels" ? "reel" : ig[1].toLowerCase();
      const permalink = `https://www.instagram.com/${kind}/${ig[2]}/`;
      return { type: "socialEmbed", value: `<blockquote class="instagram-media" data-instgrm-permalink="${permalink}" data-instgrm-version="14" style="margin:1rem auto;max-width:540px;width:100%"><a href="${permalink}">${permalink}</a></blockquote>` };
    }
    // 5. Facebook video / reel / post URL -> Facebook plugin iframe (aspect-ratio preserved)
    if (isFacebookUrl(s)) {
      return { type: "socialEmbed", value: buildFacebookIframeHtml(s) };
    }
    // 6. Facebook XFBML embed code (<div class="fb-video" data-href="...">)
    if (/fb-video|fb-post/i.test(s)) {
      const fbHref = extractFacebookHref(s);
      if (fbHref) {
        return { type: "socialEmbed", value: buildFacebookIframeHtml(fbHref, { isVideo: /fb-video/i.test(s) }) };
      }
    }
    // 7. Pasted embed HTML (<blockquote ...> or <iframe ...>) — strip <script> tags, keep embed markup
    if (/<blockquote[\s>]|<iframe[\s>]/i.test(s)) {
      const cleaned = s.replace(/<script[\s\S]*?<\/script>/gi, "").trim();
      if (cleaned) {
        const value = /facebook\.com\/plugins\//i.test(cleaned) ? normalizeFacebookIframeHtml(cleaned) : cleaned;
        return { type: "socialEmbed", value };
      }
    }
    return null;
  };

  const saveVideo = () => {
    const parsed = parseSocialOrVideo(video || "");
    if (!parsed) return toast.error("सही YouTube, Twitter/X, Instagram, Facebook लिंक या इंबेड कोड डालें");
    const q = quill();
    q.insertEmbed(at.current, parsed.type, parsed.value, "user");
    q.setSelection(at.current + 1, 0, "silent");
    at.current = at.current + 1;
    setVideo(null);
    toast.success("वीडियो / सोशल पोस्ट खबर में जुड़ गया");
  };

  const uploadAndInsertVideos = async (files) => {
    const list = [...files].filter((f) => f.type.startsWith("video/"));
    if (!list.length) return toast.error("कृपया MP4, WebM या MOV वीडियो चुनें");
    setBusy(`वीडियो अपलोड हो रहा है… 0/${list.length}`);
    const { videos, failed } = await uploadVideos(list, (d, t) => setBusy(`वीडियो अपलोड हो रहा है… ${d}/${t}`));
    setBusy("");
    const q = quill();
    videos.forEach((v) => {
      q?.insertEmbed(at.current, "nativeVideo", v.url, "user");
      q?.setSelection(at.current + 1, 0, "silent");
      at.current += 1;
    });
    if (videos.length) {
      setVideo(null);
      toast.success(videos.length > 1 ? `${videos.length} वीडियो खबर में जुड़ गए` : "वीडियो खबर में जुड़ गया");
    }
    if (failed.length) toast.error(`अपलोड नहीं हुआ: ${failed[0]}`);
  };

  const n = words(value);
  const setV = (k) => (e) => setDlg((d) => ({ ...d, v: { ...d.v, [k]: e.target.value } }));

  return (
    <div ref={wrap} className="admin-editor relative rounded-lg bg-white">
      {/* like WordPress: [Add Media] + [Add Video/Social] on the left, Visual | Code tabs on the right */}
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { if (!code) remember(); setMedia(true); }} className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-gray-50 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:border-blue-600 hover:text-blue-700">
            <span aria-hidden>📷</span> फोटो जोड़ें (एक या कई)
          </button>
          <button type="button" onClick={() => { if (!code) remember(); setVideo(""); }} className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-gray-50 px-3 py-1.5 text-sm font-semibold text-gray-800 hover:border-red-600 hover:text-red-700">
            <span aria-hidden>🎬</span> वीडियो / ट्वीट / इंस्टा डालें
          </button>
        </div>
        <div className="flex text-sm">
          {[[false, "Visual"], [true, "Code (HTML)"]].map(([c, l]) => (
            <button key={l} type="button" onClick={() => { setCode(c); select(null); }} className={`-mb-2 rounded-t-md border px-3 py-1.5 ${code === c ? "border-gray-300 border-b-white bg-white font-bold" : "border-transparent bg-gray-100 text-gray-600 hover:text-black"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {code && (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          className="block min-h-[380px] w-full rounded-md border border-gray-300 bg-gray-50 p-3 font-mono text-[13px] leading-6 outline-none focus:border-blue-600"
        />
      )}
      <div className={code ? "hidden" : ""}>
        <ReactQuill forwardedRef={rq} theme="snow" value={value} onChange={onChange} modules={modules} placeholder="खबर यहाँ लिखें… फोटो को सीधे यहाँ चिपका (Ctrl+V) या खींचकर छोड़ भी सकते हैं।" />
      </div>
      {media && (
        <MediaLibrary modal modes={["insert", "gallery", "featured"]} mode="insert" title={title} onClose={() => setMedia(false)} onDone={mediaDone} />
      )}

      {/* ---------- always-accessible quick delete button on every video / social embed ---------- */}
      {embedBtns.map((em, i) => (
        <button
          key={i}
          type="button"
          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.stopPropagation(); deleteNode(em.node); }}
          title="वीडियो / इंबेड हटाएँ"
          style={{ top: em.top + 8, left: Math.max(4, em.left + em.width - 78) }}
          className="absolute z-10 rounded-md border border-red-200 bg-white/95 px-2 py-1 text-xs font-bold text-red-700 shadow hover:bg-red-600 hover:text-white"
        >
          🗑️ हटाएँ
        </button>
      ))}

      {/* ---------- selected photo or embed: frame + resize handles (photo) + toolbar ---------- */}
      {box && (
        <>
          <div className="pointer-events-none absolute z-10 rounded-md ring-2 ring-blue-600" style={{ top: box.top, left: box.left, width: box.width, height: box.height }}>
            {box.kind === "figure" && ["l", "r"].map((side) => (
              <span
                key={side}
                onPointerDown={startResize(side)}
                title="खींचकर फोटो छोटी / बड़ी करें"
                className={`pointer-events-auto absolute top-1/2 h-10 w-3 -translate-y-1/2 cursor-ew-resize touch-none rounded-full border-2 border-white bg-blue-600 shadow ${side === "l" ? "-left-1.5" : "-right-1.5"}`}
              />
            ))}
            {box.kind === "figure" && ["tl", "tr", "bl", "br"].map((c) => (
              <span
                key={c}
                onPointerDown={startResize(c.endsWith("l") ? "l" : "r")}
                className={`pointer-events-auto absolute h-3.5 w-3.5 touch-none rounded-sm border-2 border-white bg-blue-600 shadow ${c[0] === "t" ? "-top-1.5" : "-bottom-1.5"} ${c[1] === "l" ? "-left-1.5" : "-right-1.5"} ${c === "tr" || c === "bl" ? "cursor-nesw-resize" : "cursor-nwse-resize"}`}
              />
            ))}
            {dragPct !== null && <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-black/75 px-2 py-1 text-sm font-bold text-white">{dragPct}%</span>}
          </div>
          {box.kind === "figure" && box.v && dragPct === null && (
            <div
              className="absolute z-20 flex max-w-[calc(100%-8px)] flex-wrap items-center gap-0.5 rounded-lg border border-gray-300 bg-white p-1 text-xs shadow-lg"
              style={{
                // above the photo; if there is no room (photo right under the editor toolbar) then below it
                ...(box.top > 130 ? { top: box.top - 8, transform: "translateY(-100%)" } : { top: box.top + box.height + 8 }),
                left: Math.max(Math.min(box.left, (wrap.current?.clientWidth || 600) - 330), 4),
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {LAYOUTS.map(([c, label, icon]) => (
                <button key={c || "none"} type="button" title={label} onClick={() => updateFig({ layout: c, size: c === box.v.layout ? box.v.size : sizeFor(c, c ? box.v.size : 100) })} className={`h-7 min-w-7 rounded px-1.5 text-base leading-none ${box.v.layout === c ? "bg-blue-600 text-white" : "hover:bg-gray-100"}`}>
                  {icon}
                </button>
              ))}
              <span className="mx-1 h-5 w-px bg-gray-300" />
              {SIZES.map((n) => (
                <button key={n} type="button" title={`चौड़ाई ${n}%`} onClick={() => updateFig({ size: n })} className={`h-7 rounded px-1.5 font-bold ${box.v.size === n ? "bg-blue-600 text-white" : "hover:bg-gray-100"}`}>
                  {n}%
                </button>
              ))}
              <span className="mx-1 h-5 w-px bg-gray-300" />
              <button type="button" onClick={openFigDialog} className="h-7 rounded px-2 font-bold hover:bg-gray-100" title="कैप्शन, Alt text">✏️ कैप्शन</button>
              <button type="button" onClick={deleteSelected} className="h-7 rounded px-2 hover:bg-red-50" title="फोटो हटाएँ">🗑️</button>
            </div>
          )}
          {box.kind === "embed" && (
            <div
              className="absolute z-20 flex max-w-[calc(100%-8px)] flex-wrap items-center gap-1 rounded-lg border border-gray-300 bg-white p-1 text-xs shadow-lg"
              style={{
                ...(box.top > 130 ? { top: box.top - 8, transform: "translateY(-100%)" } : { top: box.top + box.height + 8 }),
                left: Math.max(Math.min(box.left, (wrap.current?.clientWidth || 600) - 360), 4),
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {box.fbHref && Object.entries(FB_RATIOS).map(([key, cfg]) => (
                <button key={key} type="button" onClick={() => updateFbRatio(key)} className="h-7 rounded px-2 font-semibold hover:bg-blue-50 hover:text-blue-700" title={`वीडियो आकार: ${cfg.label}`}>
                  {cfg.label}
                </button>
              ))}
              {box.hasIframe && (
                <button type="button" onClick={toggleEmbedPlay} className={`h-7 rounded px-2 font-semibold ${box.playing ? "bg-blue-600 text-white" : "hover:bg-gray-100"}`} title="एडिटर में वीडियो चलाएँ या लॉक करें">
                  {box.playing ? "🔒 लॉक करें" : "▶ चलाकर देखें"}
                </button>
              )}
              <button type="button" onClick={deleteSelected} className="h-7 rounded bg-red-50 px-2 font-bold text-red-700 hover:bg-red-600 hover:text-white" title="वीडियो / इंबेड हटाएँ">
                🗑️ हटाएँ
              </button>
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-x border-b border-gray-300 bg-gray-50 px-3 py-1.5 text-xs text-gray-600">
        <span>{busy ? <b className="text-red-700">{busy}</b> : "फोटो या वीडियो पर क्लिक: बदलें / हटाएँ • फोटो के किनारे खींचकर छोटी-बड़ी करें"}</span>
        <span>
          {n} शब्द • पढ़ने में ~{Math.max(1, Math.round(n / 200))} मिनट {n > 0 && n < 150 && <b className="text-amber-700">• Google के लिए 300+ शब्द बेहतर</b>}
        </span>
      </div>

      {/* ---------- photo dialog ---------- */}
      {dlg && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={() => setDlg(null)}>
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{dlg.edit !== null ? "फोटो बदलें" : "खबर में फोटो डालें"}</h3>
              <button type="button" onClick={() => setDlg(null)} className="h-8 w-8 rounded-full bg-gray-100 font-bold">×</button>
            </div>

            {!dlg.v.src ? (
              <div className="space-y-4">
                <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-center hover:border-red-400">
                  <span className="text-3xl">⬆️</span>
                  <span className="font-bold">{busy || "कंप्यूटर / मोबाइल से फोटो अपलोड करें"}</span>
                  <span className="text-xs text-gray-500">कई फोटो एक साथ चुनें तो सब कर्सर की जगह जुड़ जाएँगी</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={async (e) => {
                      const files = [...e.target.files];
                      e.target.value = "";
                      if (files.length > 1) {
                        setDlg(null);
                        return uploadAndInsert(files);
                      }
                      setBusy("फोटो अपलोड हो रही है…");
                      const { images, failed } = await uploadEach(files);
                      setBusy("");
                      if (failed.length) return toast.error(failed[0]);
                      const im = images[0];
                      setDlg((d) => d && { ...d, v: { ...d.v, src: im.url, width: im.width || "", height: im.height || "" } });
                    }}
                  />
                </label>
                {storyPhotos.length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-bold text-gray-700">या इस खबर की फोटो में से चुनें</p>
                    <div className="flex flex-wrap gap-2">
                      {storyPhotos.map((im, i) => (
                        <button key={im.url + i} type="button" onClick={() => setDlg((d) => ({ ...d, v: { ...d.v, src: im.url, alt: im.alt || "", caption: im.caption || "", width: im.width || "", height: im.height || "" } }))} className="overflow-hidden rounded-lg ring-red-600 hover:ring-2">
                          <img src={im.url} alt="" className="h-20 w-28 object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <p className="mb-2 text-sm font-bold text-gray-700">या फोटो का लिंक</p>
                  <input
                    placeholder="https://… (Enter दबाएँ)"
                    className={inputCls}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      const u = e.currentTarget.value.trim();
                      if (!/^https?:\/\/\S+$/.test(u)) return toast.error("सही लिंक डालें");
                      setDlg((d) => ({ ...d, v: { ...d.v, src: u } }));
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
                <div>
                  <div className="rounded-lg border bg-gray-50 p-2">
                    <img src={dlg.v.src} alt="" style={{ width: `${clampSize(dlg.v.size)}%` }} className={`rounded object-contain ${dlg.v.layout === "img-center" ? "mx-auto" : dlg.v.layout === "img-right" ? "ml-auto" : ""}`} />
                  </div>
                  {dlg.edit === null && (
                    <button type="button" onClick={() => setDlg((d) => ({ ...d, v: { ...d.v, src: "" } }))} className="mt-2 text-xs font-bold text-red-700 underline">दूसरी फोटो चुनें</button>
                  )}
                </div>
                <div className="space-y-3">
                  <label className="block">
                    <span className="mb-1 block text-sm font-bold text-gray-700">कैप्शन</span>
                    <input value={dlg.v.caption} onChange={setV("caption")} maxLength={300} className={inputCls} placeholder="फोटो के नीचे दिखने वाली लाइन" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-sm font-bold text-gray-700">Alt text (Google के लिए)</span>
                    <input value={dlg.v.alt} onChange={setV("alt")} maxLength={200} className={inputCls} placeholder={title ? `खाली = “${title.slice(0, 40)}…”` : "फोटो में क्या है"} />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-sm font-bold text-gray-700">लिंक (वैकल्पिक)</span>
                    <input value={dlg.v.link || ""} onChange={setV("link")} className={inputCls} placeholder="https://… (फोटो पर क्लिक करने से खुलेगा)" />
                  </label>
                  <div>
                    <span className="mb-1 block text-sm font-bold text-gray-700">जगह (Align)</span>
                    <div className="grid grid-cols-2 gap-2">
                      {LAYOUTS.map(([c, l, icon]) => (
                        <button key={c || "none"} type="button" onClick={() => setDlg((d) => ({ ...d, v: { ...d.v, layout: c, size: sizeFor(c, c ? d.v.size : 100) } }))} className={`rounded-lg border px-2 py-1.5 text-sm font-semibold ${dlg.v.layout === c ? "border-red-600 bg-red-50 text-red-700" : "border-gray-300"}`}>
                          {icon} {l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="mb-1 flex items-center justify-between text-sm font-bold text-gray-700">
                      साइज़ (चौड़ाई) <span className="rounded bg-gray-100 px-2 py-0.5 text-xs">{clampSize(dlg.v.size)}%</span>
                    </span>
                    <input type="range" min={10} max={100} step={1} value={clampSize(dlg.v.size)} onChange={(e) => setDlg((d) => ({ ...d, v: { ...d.v, size: Number(e.target.value) } }))} className="w-full accent-red-600" />
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {SIZES.map((n) => (
                        <button key={n} type="button" onClick={() => setDlg((d) => ({ ...d, v: { ...d.v, size: n } }))} className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${clampSize(dlg.v.size) === n ? "border-red-600 bg-red-600 text-white" : "border-gray-300"}`}>
                          {n === 100 ? "पूरी" : `${n}%`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Btn type="button" onClick={saveFigure}>{dlg.edit !== null ? "अपडेट करें" : "खबर में डालें"}</Btn>
                    {dlg.edit !== null && <Btn type="button" color="gray" onClick={removeFigure}>फोटो हटाएँ</Btn>}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------- Direct Video Upload + YouTube / Twitter / Instagram / Facebook embed dialog ---------- */}
      {video !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => !busy && setVideo(null)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-extrabold">खबर में वीडियो या सोशल पोस्ट डालें</h3>
              <button type="button" disabled={!!busy} onClick={() => setVideo(null)} className="h-8 w-8 rounded-full bg-gray-100 font-bold">×</button>
            </div>

            <label className="mb-4 flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-5 text-center hover:border-red-500">
              <span className="text-3xl">🎬</span>
              <span className="font-bold text-gray-800">{busy || "सीधा वीडियो अपलोड करें (एक या कई वीडियो)"}</span>
              <span className="text-xs text-gray-500">MP4, WebM, MOV (अधिकतम 100 MB) — वीडियो कर्सर की जगह खबर के बीच में जुड़ जाएगा</span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                multiple
                hidden
                disabled={!!busy}
                onChange={(e) => {
                  const files = [...e.target.files];
                  e.target.value = "";
                  if (files.length) uploadAndInsertVideos(files);
                }}
              />
            </label>

            <div className="border-t pt-4">
              <label className="mb-1 block text-sm font-bold text-gray-700">या YouTube / Twitter (X) / Instagram / Facebook का लिंक या Embed Code पेस्ट करें</label>
              <textarea
                rows={4}
                value={video}
                onChange={(e) => setVideo(e.target.value)}
                className={inputCls}
                placeholder={"लिंक: https://facebook.com/... या https://instagram.com/reel/... या https://x.com/.../status/... या https://youtu.be/...\nया पूरा Embed Code (<iframe> / <blockquote>)"}
              />
              <p className="mt-1 text-xs text-gray-500">Facebook वीडियो/रील, ट्वीट या इंस्टाग्राम रील/पोस्ट का लिंक या इंबेड कोड डालने पर खबर में सीधा वीडियो और कार्ड दिखेगा।</p>
              <div className="mt-4 flex gap-2">
                <Btn type="button" disabled={!!busy} onClick={saveVideo}>खबर में डालें</Btn>
                <Btn type="button" color="gray" disabled={!!busy} onClick={() => setVideo(null)}>रद्द करें</Btn>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default RichEditor;
