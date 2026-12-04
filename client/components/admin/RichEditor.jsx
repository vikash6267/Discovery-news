"use client";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";
import "react-quill/dist/quill.snow.css";
import { uploadEach } from "@/lib/admin";
import { ytId } from "@/lib/youtube";
import { Btn, inputCls } from "./ui";

const LAYOUTS = [
  ["", "पूरी चौड़ाई"],
  ["img-center", "बीच में (छोटी)"],
  ["img-left", "बाएँ, टेक्स्ट साथ में"],
  ["img-right", "दाएँ, टेक्स्ट साथ में"],
];

/* ---------- Quill: a photo with caption = <figure class><img alt><figcaption></figure> ---------- */
let registered = false;
function registerFormats(Quill) {
  if (registered) return;
  registered = true;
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
      const img = document.createElement("img");
      img.setAttribute("src", v.src);
      img.setAttribute("alt", v.alt || "");
      if (v.width) img.setAttribute("width", v.width);
      if (v.height) img.setAttribute("height", v.height);
      node.appendChild(img);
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
        width: img.getAttribute("width") || "",
        height: img.getAttribute("height") || "",
        caption: node.querySelector("figcaption")?.textContent || "",
        layout: node.getAttribute("class") || "",
      };
    }
  }
  FigureBlot.blotName = "figure";
  FigureBlot.tagName = "FIGURE";
  Quill.register(FigureBlot, true);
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
 *  - click a photo inside the text to change its caption / alt / layout or remove it
 */
const RichEditor = forwardRef(function RichEditor({ value, onChange, storyPhotos = [], title = "" }, ref) {
  const rq = useRef(null);
  const at = useRef(0); // where the next photo / video goes
  const [dlg, setDlg] = useState(null); // photo dialog: { edit: index|null, v: {src, alt, caption, layout, width, height} }
  const [video, setVideo] = useState(null); // video dialog: url string
  const [busy, setBusy] = useState("");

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

  // paste / drop photos straight into the text + click a photo to edit it
  useEffect(() => {
    let root = null;
    let tries = 0;
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      remember();
      uploadAndInsert(files);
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
    const onClick = (e) => {
      const fig = e.target.closest?.("figure");
      if (!fig) return;
      const q = quill();
      const blot = q?.constructor.find(fig);
      if (!blot) return;
      setDlg({ edit: q.getIndex(blot), v: blot.constructor.value(fig) });
    };
    const attach = () => {
      root = quill()?.root;
      if (!root) {
        if (tries++ < 50) timer = setTimeout(attach, 100);
        return;
      }
      root.addEventListener("paste", onPaste, true);
      root.addEventListener("drop", onDrop, true);
      root.addEventListener("click", onClick);
    };
    let timer = setTimeout(attach, 0);
    return () => {
      clearTimeout(timer);
      if (root) {
        root.removeEventListener("paste", onPaste, true);
        root.removeEventListener("drop", onDrop, true);
        root.removeEventListener("click", onClick);
      }
    };
  }, [uploadAndInsert]);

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
            setDlg({ edit: null, v: { src: "", alt: "", caption: "", layout: "", width: "", height: "" } });
          },
          video: () => {
            remember();
            setVideo("");
          },
        },
      },
      clipboard: { matchVisual: false },
      history: { delay: 800, maxStack: 200, userOnly: true },
    }),
    []
  );

  const saveFigure = () => {
    const v = dlg.v;
    if (!v.src) return toast.error("पहले फोटो चुनें");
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

  const saveVideo = () => {
    const id = ytId(video);
    if (!id) return toast.error("YouTube का सही लिंक डालें (वीडियो या Shorts)");
    const vertical = /\/shorts\//i.test(video) ? "&vertical=1" : "";
    const q = quill();
    q.insertEmbed(at.current, "video", `https://www.youtube-nocookie.com/embed/${id}?rel=0${vertical}`, "user");
    q.setSelection(at.current + 1, 0, "silent");
    setVideo(null);
  };

  const n = words(value);
  const setV = (k) => (e) => setDlg((d) => ({ ...d, v: { ...d.v, [k]: e.target.value } }));

  return (
    <div className="admin-editor rounded-lg bg-white">
      <ReactQuill forwardedRef={rq} theme="snow" value={value} onChange={onChange} modules={modules} placeholder="खबर यहाँ लिखें… फोटो को सीधे यहाँ चिपका (Ctrl+V) या खींचकर छोड़ भी सकते हैं।" />
      <div className="flex flex-wrap items-center justify-between gap-2 border-x border-b border-gray-300 bg-gray-50 px-3 py-1.5 text-xs text-gray-600">
        <span>{busy ? <b className="text-red-700">{busy}</b> : "फोटो पर क्लिक करके कैप्शन / Alt / जगह बदलें"}</span>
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
                  <img src={dlg.v.src} alt="" className="w-full rounded-lg border object-contain" />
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
                  <div>
                    <span className="mb-1 block text-sm font-bold text-gray-700">जगह</span>
                    <div className="grid grid-cols-2 gap-2">
                      {LAYOUTS.map(([c, l]) => (
                        <button key={c || "full"} type="button" onClick={() => setDlg((d) => ({ ...d, v: { ...d.v, layout: c } }))} className={`rounded-lg border px-2 py-1.5 text-sm font-semibold ${dlg.v.layout === c ? "border-red-600 bg-red-50 text-red-700" : "border-gray-300"}`}>
                          {l}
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

      {/* ---------- YouTube dialog ---------- */}
      {video !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => setVideo(null)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3 text-lg font-extrabold">खबर में YouTube वीडियो डालें</h3>
            <input autoFocus value={video} onChange={(e) => setVideo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), saveVideo())} className={inputCls} placeholder="https://youtu.be/…  या  youtube.com/shorts/…" />
            <p className="mt-1 text-xs text-gray-500">वीडियो खबर के बीच में ही चलेगा। Shorts अपने आप खड़े (9:16) दिखेंगे।</p>
            <div className="mt-4 flex gap-2">
              <Btn type="button" onClick={saveVideo}>डालें</Btn>
              <Btn type="button" color="gray" onClick={() => setVideo(null)}>रद्द करें</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default RichEditor;
