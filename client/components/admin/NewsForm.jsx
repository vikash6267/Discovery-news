"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { api, slugify, isEditorial, uploadInlineImages } from "@/lib/admin";
import { useAdmin } from "./AdminContext";
import { Card, Field, Btn, inputCls, PageTitle } from "./ui";
import SeoPanel from "./SeoPanel";
import PhotoManager from "./PhotoManager";
import RichEditor from "./RichEditor";
import MediaLibrary from "./MediaLibrary";
import TagInput from "./TagInput";

const TYPES = [
  ["recent-news", "ताज़ा खबर (Recent)"],
  ["top-news", "टॉप न्यूज़"],
  ["big-news", "सबसे बड़ी खबर (Lead)"],
  ["all", "ऑल न्यूज़"],
  ["Interview", "विशेष इंटरव्यू"],
  ["ground-report", "ग्राउंड रिपोर्ट"],
];

const pad = (n) => String(n).padStart(2, "0");
const toLocal = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`; };

const EMPTY = { title: "", subtitle: "", slug: "", location: "", category: "", extraCategories: [], subcategory: "", type: "recent-news", language: "Hindi", description: "", youtubeurl: "", tags: "", images: [], publishAt: "", seo: { title: "", description: "", focusKeyword: "", keywords: "", canonical: "", ogImage: "", noindex: false } };

export default function NewsForm({ id }) {
  const { user } = useAdmin();
  const router = useRouter();
  const editorial = isEditorial(user.role);
  const [f, setF] = useState(EMPTY);
  const [menu, setMenu] = useState([]);
  const editor = useRef(null);
  const [library, setLibrary] = useState(null);
  // English link made from the (Hindi) title by translation; { title, slug }
  const [auto, setAuto] = useState({ title: "", slug: "" });
  const englishSlug = async (title, fresh = false) => {
    if (!fresh && auto.title === title && auto.slug) return auto.slug;
    try {
      const d = await api(`/staff/slug?title=${encodeURIComponent(title)}`);
      if (d.slug) setAuto({ title, slug: d.slug });
      return d.slug || "";
    } catch {
      return ""; // translation not possible -> Hinglish link
    }
  };
  // while the title is typed (and no link was written by hand) the English link is prepared
  useEffect(() => {
    const t = f.title.trim();
    if (!t || f.slug.trim() || auto.title === t) return;
    const timer = setTimeout(() => englishSlug(t), 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.title, f.slug]); // "featured" | "gallery" – the media window opened from the form
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!id);
  const [notify, setNotify] = useState(false);
  const [curStatus, setCurStatus] = useState(""); // status of the story being edited ("" = new)
  const [autoSavedAt, setAutoSavedAt] = useState("");
  const [recover, setRecover] = useState(null); // unsaved local backup found on load
  const dirtyRef = useRef(false);
  const draftKey = `mp_news_autosave_${id || "new"}`;

  useEffect(() => {
    api("/public/menu").then((d) => setMenu(d.categories || []));
    const checkBackup = () => {
      try {
        const raw = localStorage.getItem(draftKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed?.f && (parsed.f.title?.trim() || (parsed.f.description && parsed.f.description !== "<p><br></p>"))) {
          setRecover(parsed);
        }
      } catch {}
    };
    if (id) {
      api(`/staff/news/${id}`)
        .then(({ news: n }) => {
          setF({
            title: n.title || "", subtitle: n.subtitle || "", slug: n.slug || "", location: n.location || "",
            category: n.category || "",
            extraCategories: (n.extraCategories || []).map((c) => (typeof c === "object" ? c._id : c)).filter(Boolean),
            subcategory: n.subcategory || "", type: n.type || "recent-news",
            language: n.language || "Hindi", description: n.description || "", youtubeurl: n.youtubeurl || "",
            tags: (n.tag || []).join(", "), images: n.images || [],
            seo: { ...EMPTY.seo, ...(n.seo || {}), keywords: (n.seo?.keywords || []).join(", ") },
          });
          setCurStatus(n.status || "");
          setF((st) => ({ ...st, publishAt: n.publish && new Date(n.publish) > new Date() ? toLocal(n.publish) : "" }));
          setLoaded(true);
          checkBackup();
        })
        .catch((e) => toast.error(e.message));
    } else {
      checkBackup();
    }
  }, [id, draftKey]);

  // Auto-save form to localStorage every 1.5s while editing so power loss / accidental back never loses work
  useEffect(() => {
    if (!loaded) return;
    const hasContent = Boolean(f.title?.trim() || (f.description && f.description !== "<p><br></p>") || f.images?.length);
    if (!hasContent) return;
    dirtyRef.current = true;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({ savedAt: Date.now(), f }));
        setAutoSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      } catch {}
    }, 1500);
    return () => clearTimeout(t);
  }, [f, loaded, draftKey]);

  // Warn before accidentally closing/refreshing tab with unsaved changes
  useEffect(() => {
    const onUnload = (e) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  const subs = useMemo(() => menu.find((c) => c._id === f.category)?.subCategories || [], [menu, f.category]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const setImages = (fn) => setF((s) => ({ ...s, images: typeof fn === "function" ? fn(s.images) : fn }));
  const asPhoto = (im) => ({ url: im.url, public_id: im.key || im.public_id || "", caption: im.caption || "", alt: im.alt || "", ...(im.width ? { width: im.width, height: im.height } : {}) });
  // gallery: add photos chosen in the media library (no duplicates)
  const addToGallery = (items) => {
    setImages((cur) => [...cur, ...items.filter((i) => !cur.some((c) => c.url === i.url)).map(asPhoto)]);
    toast.success(`${items.length} फोटो गैलरी में जुड़ गई`);
  };
  // featured image = the first photo
  const setFeatured = (im) => {
    if (!im) return;
    setImages((cur) => [asPhoto({ ...(cur.find((c) => c.url === im.url) || {}), ...im }), ...cur.filter((c) => c.url !== im.url)]);
    toast.success("मुख्य फोटो सेट हो गई");
  };

  const submit = (e) => {
    e.preventDefault();
    save(false);
  };

  // asDraft = "save for later": only title + category are needed, the story stays private to its writer.
  const save = async (asDraft) => {
    if (!f.title.trim()) return toast.error("शीर्षक लिखें");
    if (!f.category) return toast.error("कैटेगरी चुनें");
    if (!asDraft) {
      if (!f.description || f.description === "<p><br></p>") return toast.error("खबर का मुख्य हिस्सा लिखें");
      if (!f.location.trim()) return toast.error("जिला / स्थान लिखें");
    }
    setBusy(true);
    try {
      const tag = f.tags.split(",").map((t) => t.trim()).filter(Boolean);
      // photos pasted into the text as data are uploaded first (keeps the story small and fast)
      const description = f.description.includes("data:image/") ? await uploadInlineImages(f.description) : f.description;
      const slug = f.slug.trim() || (await englishSlug(f.title.trim())) || slugify(f.title);
      const body = {
        ...(id ? { id } : {}),
        title: f.title, subtitle: f.subtitle, slug, location: f.location,
        category: f.category,
        extraCategories: JSON.stringify(f.extraCategories.filter((x) => x && x !== f.category)),
        subcategory: f.subcategory || "", type: f.type, language: f.language,
        description, youtubeurl: f.youtubeurl,
        images: JSON.stringify(f.images), tag: JSON.stringify(tag.length ? tag : [f.title.split(" ")[0]]),
        seo: { ...f.seo, keywords: f.seo.keywords.split(",").map((k) => k.trim()).filter(Boolean) },
        notificationSend: notify,
        ...(asDraft ? { saveAs: "draft" } : {}),
        ...(editorial && f.publishAt ? { publishAt: new Date(f.publishAt).toISOString() } : {}),
      };
      await api(id ? "/news/update" : "/news/create", { method: id ? "PUT" : "POST", body });
      dirtyRef.current = false;
      try { localStorage.removeItem(draftKey); } catch {}
      setRecover(null);
      if (asDraft) {
        toast.success("ड्राफ्ट सेव हो गया – बाद में ‘सभी खबरें → ड्राफ्ट’ से खोलकर पूरा करें");
        router.push("/admin/news?status=draft");
      } else {
        const scheduled = editorial && f.publishAt && new Date(f.publishAt) > new Date();
        toast.success(!editorial ? "खबर संपादक को समीक्षा के लिए भेज दी गई" : scheduled ? "खबर शेड्यूल हो गई – तय समय पर अपने आप लाइव होगी" : "खबर सेव / प्रकाशित हो गई");
        router.push("/admin/news");
      }
    } catch (err) {
      toast.error(err.message);
    }
    setBusy(false);
  };

  if (!loaded) return <p className="text-gray-500">लोड हो रहा है…</p>;

  return (
    <form onSubmit={submit}>
      <PageTitle actions={
        <>
          {autoSavedAt && <span className="self-center text-xs font-semibold text-green-700">✓ ऑटो-सेव ({autoSavedAt})</span>}
          {(!curStatus || curStatus === "draft") && <Btn type="button" color="gray" disabled={busy} onClick={() => save(true)}>ड्राफ्ट सेव करें</Btn>}
          <Btn disabled={busy}>
            {busy ? "सेव हो रहा है…" : !editorial ? "संपादक को भेजें" : f.publishAt && new Date(f.publishAt) > new Date() ? "शेड्यूल करें" : curStatus && curStatus !== "draft" ? "अपडेट करें" : "प्रकाशित करें"}
          </Btn>
        </>
      }>
        {id ? (curStatus === "draft" ? "ड्राफ्ट खबर" : "खबर संपादित करें") : "नई खबर"}
      </PageTitle>
      {recover && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <span>
            <b>⚠️ अधूरी खबर का ऑटो-सेव मिला</b> ({new Date(recover.savedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}) — {recover.f.title ? `“${recover.f.title.slice(0, 50)}”` : "बिना शीर्षक"}
          </span>
          <div className="flex gap-2">
            <Btn type="button" onClick={() => { setF({ ...EMPTY, ...recover.f }); setRecover(null); toast.success("अधूरी खबर वापस लोड हो गई"); }}>वापस लोड करें</Btn>
            <Btn type="button" color="gray" onClick={() => { try { localStorage.removeItem(draftKey); } catch {}; setRecover(null); }}>हटाएँ</Btn>
          </div>
        </div>
      )}
      {curStatus === "draft" && <p className="mb-4 rounded-lg bg-gray-100 p-3 text-sm font-semibold text-gray-700">यह ड्राफ्ट है – अभी सिर्फ आपको दिख रहा है। तैयार होने पर नीचे वाले बटन से {editorial ? "प्रकाशित / शेड्यूल" : "संपादक को भेजें"}।</p>}
      {!editorial && (
        <p className="mb-4 rounded-lg bg-yellow-50 p-3 text-sm font-semibold text-yellow-800">आपकी खबर सीधे लाइव नहीं होगी — पहले संपादक जाँचेगा और अप्रूव करने के बाद ही प्रकाशित होगी।</p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card className="space-y-4">
            <Field label="शीर्षक *"><input required value={f.title} onChange={set("title")} className={inputCls} placeholder="खबर का शीर्षक" /></Field>
            <Field label="उप-शीर्षक"><input value={f.subtitle} onChange={set("subtitle")} className={inputCls} /></Field>
            {/* a <div>, not the <label> of Field: a label would forward clicks inside the editor to its first toolbar button */}
            <div>
              <span className="mb-1 block text-sm font-bold text-gray-700">खबर *</span>
              <RichEditor ref={editor} value={f.description} onChange={(v) => setF((s) => ({ ...s, description: v }))} storyPhotos={f.images} title={f.title} onGallery={addToGallery} onFeatured={setFeatured} />
            </div>
          </Card>

          <PhotoManager images={f.images} setImages={setImages} title={f.title} onInsert={(im) => editor.current?.insertImage(im)} onLibrary={() => setLibrary("gallery")} />
          <SeoPanel f={f} setF={setF} />
        </div>

        <div className="space-y-4">
          {/* like WordPress "Featured image" */}
          <Card className="space-y-2">
            <h2 className="font-extrabold">मुख्य फोटो (Featured image)</h2>
            {f.images[0] ? (
              <>
                <button type="button" onClick={() => setLibrary("featured")} className="block w-full overflow-hidden rounded-lg border" title="मुख्य फोटो बदलें">
                  <img src={f.images[0].url} alt="" className="aspect-video w-full object-cover" />
                </button>
                <p className="text-xs text-gray-500">फोटो पर क्लिक करके बदलें। यही खबर में सबसे ऊपर, होम पेज कार्ड और WhatsApp / Facebook शेयर में दिखेगी।</p>
                <div className="flex gap-3 text-sm">
                  <button type="button" onClick={() => setLibrary("featured")} className="text-blue-700 underline">मुख्य फोटो बदलें</button>
                  <button type="button" onClick={() => setImages((cur) => cur.slice(1))} className="text-red-600 underline">मुख्य फोटो हटाएँ</button>
                </div>
              </>
            ) : (
              <button type="button" onClick={() => setLibrary("featured")} className="text-sm font-semibold text-blue-700 underline">मुख्य फोटो सेट करें</button>
            )}
          </Card>
          <Card className="space-y-4">
            <Field label="प्राइमरी कैटेगरी *">
              <select required value={f.category} onChange={(e) => setF((s) => ({ ...s, category: e.target.value, extraCategories: s.extraCategories.filter((x) => x !== e.target.value), subcategory: "" }))} className={inputCls}>
                <option value="">— चुनें —</option>
                {menu.map((c) => <option key={c._id} value={c._id}>{c.name}{c.kind === "division" ? " (संभाग)" : ""}</option>)}
              </select>
            </Field>
            {menu.length > 0 && (
              <div>
                <span className="mb-1 block text-sm font-bold text-gray-700">अतिरिक्त कैटेगरी (वैकल्पिक)</span>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-gray-300 bg-gray-50 p-2 text-xs">
                  {menu.filter((c) => c._id !== f.category).map((c) => {
                    const checked = f.extraCategories.includes(c._id);
                    return (
                      <label key={c._id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-white">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setF((s) => ({
                              ...s,
                              extraCategories: e.target.checked ? [...s.extraCategories, c._id] : s.extraCategories.filter((x) => x !== c._id),
                            }))
                          }
                        />
                        <span>{c.name}{c.kind === "division" ? " (संभाग)" : ""}</span>
                      </label>
                    );
                  })}
                </div>
                <span className="mt-1 block text-xs text-gray-500">यह खबर प्राइमरी के साथ-साथ चुनी हुई दूसरी कैटेगरी में भी दिखेगी।</span>
              </div>
            )}
            {subs.length > 0 && (
              <Field label="जिला / सब-कैटेगरी" hint="संभाग चुनने पर यहाँ उसके जिले आएँगे। मध्य प्रदेश की खबर संभाग + जिला चुनकर डालें; बाकी राज्यों की खबर ‘देश’ में जुड़ती है।">
                <select value={f.subcategory} onChange={set("subcategory")} className={inputCls}>
                  <option value="">— कोई नहीं —</option>
                  {subs.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="जिला / स्थान *"><input required value={f.location} onChange={set("location")} className={inputCls} placeholder="जैसे: भोपाल" /></Field>
            <Field label="खबर का प्रकार">
              <select value={f.type} onChange={set("type")} className={inputCls}>
                {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <div>
              <span className="mb-1 block text-sm font-bold text-gray-700">टैग (Tags)</span>
              <TagInput value={f.tags} onChange={(v) => setF((s) => ({ ...s, tags: v }))} />
              <span className="mt-1 block text-xs text-gray-500">वेबसाइट पर नहीं दिखते – सिर्फ अंदर: Google कीवर्ड, सर्च और ‘सम्बंधित खबरें’ के काम आते हैं।</span>
            </div>
            {editorial && (
              <Field label="प्रकाशन का समय (वैकल्पिक)" hint="भविष्य का समय चुनने पर खबर पहले से तैयार रहेगी और तय समय पर अपने आप लाइव होगी। खाली = तुरंत।">
                <input type="datetime-local" value={f.publishAt} onChange={set("publishAt")} className={inputCls} />
              </Field>
            )}
            <Field label="URL स्लग (English लिंक)" hint="हिंदी शीर्षक का English अनुवाद करके अपने आप बनता है (खाली छोड़ें तो यही लगेगा)। लिंक पहले से मौजूद हो तो पीछे -2, -3 जुड़ जाता है।">
                <div className="flex gap-2">
                  <input value={f.slug} onChange={set("slug")} className={inputCls} placeholder={(auto.title === f.title.trim() && auto.slug) || slugify(f.title) || "auto"} />
                  <button
                    type="button"
                    title="शीर्षक से English लिंक बनाएँ"
                    onClick={async () => {
                      if (!f.title.trim()) return toast.error("पहले शीर्षक लिखें");
                      const s = await englishSlug(f.title.trim(), true);
                      if (s) setF((x) => ({ ...x, slug: s }));
                      else toast.error("अनुवाद नहीं हो पाया – लिंक खुद लिखें");
                    }}
                    className="shrink-0 rounded-lg border border-gray-300 px-3 text-sm font-semibold hover:bg-gray-50"
                  >
                    🔄 English
                  </button>
                </div>
              </Field>
            <Field label="YouTube लिंक (वैकल्पिक)"><input value={f.youtubeurl} onChange={set("youtubeurl")} className={inputCls} /></Field>
            {!id && editorial && (
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> नोटिफिकेशन भेजें</label>
            )}
          </Card>
        </div>
      </div>
      {library && (
        <MediaLibrary
          modal
          mode={library}
          modes={[library]}
          onClose={() => setLibrary(null)}
          onDone={(items, _set, mode) => {
            setLibrary(null);
            if (mode === "featured") setFeatured(items[0]);
            else addToGallery(items);
          }}
        />
      )}
    </form>
  );
}
