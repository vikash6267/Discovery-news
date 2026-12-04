"use client";
import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { uploadEach } from "@/lib/admin";
import { Card, Btn, inputCls } from "./ui";

/**
 * Story photos, WordPress style:
 *  - drag & drop or choose many photos at once (each uploads on its own, with progress)
 *  - the first photo is the "featured" photo (top of the story, Google / WhatsApp preview); ★ makes any photo featured
 *  - every photo has a caption (shown under it) and an alt text (for Google Images)
 *  - drag a card (or use ‹ ›) to change the order; "खबर में डालें" puts the photo inside the story text
 */
export default function PhotoManager({ images, setImages, title, onInsert, onLibrary }) {
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(null); // { done, total }
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);
  const dragFrom = useRef(null);

  const upload = async (files) => {
    const list = [...(files || [])].filter((f) => f.type.startsWith("image/"));
    if (!list.length) return toast.error("सिर्फ फोटो (JPG, PNG, WEBP) चुनें");
    setProgress({ done: 0, total: list.length });
    const { images: up, failed } = await uploadEach(list, (done, total) => setProgress({ done, total }));
    setProgress(null);
    if (up.length) {
      setImages((cur) => [...cur, ...up.map((im) => ({ ...im, caption: "", alt: "" }))]);
      toast.success(`${up.length} फोटो जुड़ गई`);
    }
    if (failed.length) toast.error(`${failed.length} फोटो अपलोड नहीं हुई: ${failed[0]}`, { duration: 6000 });
  };

  const addUrl = () => {
    if (!/^https?:\/\/\S+$/.test(url.trim())) return toast.error("सही फोटो लिंक डालें (https://…)");
    setImages((cur) => [...cur, { url: url.trim(), public_id: "external", caption: "", alt: "" }]);
    setUrl("");
  };

  const patch = (i, k, v) => setImages((cur) => cur.map((im, j) => (j === i ? { ...im, [k]: v } : im)));
  const move = (from, to) =>
    setImages((cur) => {
      if (to < 0 || to >= cur.length || from === to) return cur;
      const next = [...cur];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });
  const remove = (i) => setImages((cur) => cur.filter((_, j) => j !== i));

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-extrabold">फोटो / गैलरी</h2>
          <p className="text-sm text-gray-500">पहली फोटो = मुख्य फोटो (खबर में सबसे ऊपर और शेयर में)। बाकी फोटो खबर के नीचे गैलरी में दिखेंगी।</p>
        </div>
        <div className="flex items-center gap-2">
          {images.length > 0 && <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-600">{images.length} फोटो</span>}
          {onLibrary && <Btn type="button" color="gray" onClick={onLibrary}>मीडिया लाइब्रेरी से चुनें</Btn>}
        </div>
      </div>

      {/* drop zone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => fileRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
        onDragOver={(e) => {
          if (dragFrom.current !== null) return;
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          if (dragFrom.current !== null) return;
          e.preventDefault();
          setDrag(false);
          upload(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${drag ? "border-red-600 bg-red-50" : "border-gray-300 bg-gray-50 hover:border-red-400"}`}
      >
        <span className="text-3xl">🖼️</span>
        {progress ? (
          <>
            <span className="font-bold text-red-700">अपलोड हो रही है… {progress.done}/{progress.total}</span>
            <span className="mt-1 h-2 w-48 overflow-hidden rounded-full bg-gray-200">
              <span className="block h-full bg-red-600 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </span>
          </>
        ) : (
          <>
            <span className="font-bold">फोटो यहाँ खींचकर छोड़ें या क्लिक करके चुनें</span>
            <span className="text-xs text-gray-500">एक साथ कई फोटो • JPG / PNG / WEBP • अधिकतम 12 MB • अपने आप छोटी और तेज़ हो जाती हैं</span>
          </>
        )}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      </div>

      {/* photo cards */}
      {images.length > 0 && (
        <ul className="grid gap-3 2xl:grid-cols-2">
          {images.map((im, i) => {
            const small = im.width && im.width < 1200;
            return (
              <li
                key={im.url + i}
                draggable
                onDragStart={() => (dragFrom.current = i)}
                onDragEnd={() => (dragFrom.current = null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom.current !== null) move(dragFrom.current, i);
                  dragFrom.current = null;
                }}
                className={`flex flex-wrap gap-3 rounded-xl border p-2 ${i === 0 ? "border-red-500 bg-red-50/40" : "border-gray-200 bg-white"}`}
              >
                <div className="relative w-28 shrink-0">
                  <button type="button" onClick={() => setPreview(im)} className="block w-full" title="बड़ी देखें">
                    <img src={im.url} alt="" className="h-24 w-28 cursor-zoom-in rounded-lg object-cover" onError={(e) => (e.currentTarget.style.opacity = 0.3)} />
                  </button>
                  {i === 0 && <span className="absolute left-1 top-1 rounded bg-red-600 px-1.5 text-[10px] font-bold text-white">★ मुख्य</span>}
                  {im.width ? (
                    <span className={`mt-1 block text-center text-[10px] ${small ? "font-bold text-amber-700" : "text-gray-500"}`} title={small ? "Google Discover में बड़ी फोटो के लिए कम से कम 1200px चौड़ी फोटो चाहिए" : ""}>
                      {im.width}×{im.height}{small ? " • छोटी" : ""}
                    </span>
                  ) : null}
                  <div className="mt-1 flex justify-center gap-1">
                    <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} className="h-6 w-7 rounded bg-gray-100 text-xs font-bold disabled:opacity-30" title="पहले">‹</button>
                    <button type="button" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} className="h-6 w-7 rounded bg-gray-100 text-xs font-bold disabled:opacity-30" title="बाद में">›</button>
                  </div>
                </div>
                <div className="min-w-[200px] flex-1 space-y-1.5">
                  <input value={im.caption || ""} onChange={(e) => patch(i, "caption", e.target.value)} maxLength={300} placeholder="कैप्शन (फोटो के नीचे दिखेगा)" className={`${inputCls} py-1.5 text-sm`} />
                  <input value={im.alt || ""} onChange={(e) => patch(i, "alt", e.target.value)} maxLength={200} placeholder={`Alt text (Google के लिए) – खाली = ${title ? "शीर्षक" : "कैप्शन"}`} className={`${inputCls} py-1.5 text-sm`} />
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {i !== 0 && (
                      <button type="button" onClick={() => move(i, 0)} className="rounded-full bg-gray-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-black">★ मुख्य बनाएँ</button>
                    )}
                    {onInsert && (
                      <button type="button" onClick={() => onInsert(im)} className="rounded-full bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700">खबर में डालें</button>
                    )}
                    <button type="button" onClick={() => remove(i)} className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white">हटाएँ</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex gap-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addUrl())} placeholder="या फोटो का लिंक चिपकाएँ (https://…)" className={inputCls} />
        <Btn type="button" color="dark" onClick={addUrl}>जोड़ें</Btn>
      </div>

      {preview && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={() => setPreview(null)}>
          <img src={preview.url} alt="" className="max-h-[85vh] max-w-full rounded-lg" />
        </div>
      )}
    </Card>
  );
}
