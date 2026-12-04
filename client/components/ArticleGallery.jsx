"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Story photos for readers:
 *  - the extra photos of the story as a grid ("फोटो गैलरी")
 *  - a full-screen viewer (slider) with next / previous, swipe on mobile, arrow keys, counter and caption
 *  - the main photo and the photos inside the story text also open in the same viewer
 */
export default function ArticleGallery({ photos = [], gridFrom = 1, hide = [], title = "", zoomSelector = "[data-zoom] img, .article-body img" }) {
  // the grid (photos already placed inside the text are not repeated); the viewer slides through every photo
  const images = photos.slice(gridFrom).filter((im) => !hide.includes(im.url));
  const [list, setList] = useState(photos);
  const [open, setOpen] = useState(-1);
  const touch = useRef(null);

  // the viewer slides through: story photos (main first), then any other photo inside the text
  useEffect(() => {
    // a photo that links somewhere (set in the editor) keeps its link and does not open the viewer
    const bodyImgs = [...document.querySelectorAll(zoomSelector)].filter((img) => !img.closest("a"));
    const extra = bodyImgs.map((img) => ({ url: img.currentSrc || img.src, alt: img.alt, caption: img.closest("figure")?.querySelector("figcaption")?.textContent || "" }));
    const all = [...photos, ...extra.filter((e) => !photos.some((im) => im.url === e.url))];
    setList(all);
    const handlers = bodyImgs.map((img) => {
      const h = () => setOpen(all.findIndex((x) => x.url === (img.currentSrc || img.src)));
      img.addEventListener("click", h);
      return [img, h];
    });
    return () => handlers.forEach(([img, h]) => img.removeEventListener("click", h));
  }, [photos, zoomSelector]);

  const n = list.length;
  const go = useCallback((d) => setOpen((i) => (i < 0 ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open < 0) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(-1);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, go]);

  const cur = open >= 0 ? list[open] : null;

  return (
    <>
      {images.length > 0 && (
        <section className="mt-8" aria-label="फोटो गैलरी">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
            <span className="h-5 w-1.5 rounded bg-red-600" /> फोटो गैलरी <span className="text-sm font-semibold text-gray-500">({images.length})</span>
          </h2>
          <div className={`grid gap-2 ${images.length === 1 ? "grid-cols-1" : images.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
            {images.map((im, i) => (
              <figure key={im.url + i} className="group relative overflow-hidden rounded-lg bg-gray-100">
                <button type="button" onClick={() => setOpen(photos.indexOf(im))} className="block w-full" aria-label={`फोटो ${i + 1} बड़ी देखें`}>
                  <img src={im.url} alt={im.alt || im.caption || `${title} – फोटो ${i + 1}`} width={im.width || undefined} height={im.height || undefined} loading="lazy" decoding="async" className="aspect-[4/3] w-full cursor-zoom-in object-cover transition-transform duration-300 group-hover:scale-105" />
                </button>
                {im.caption && <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1.5 pt-6 text-xs text-white">{im.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {cur && (
        <div
          className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(-1)}
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            touch.current = null;
          }}
        >
          <div className="flex items-center justify-between p-3 text-sm">
            <span className="rounded-full bg-white/10 px-3 py-1 font-bold">{open + 1} / {n}</span>
            <button type="button" onClick={() => setOpen(-1)} className="h-10 w-10 rounded-full bg-white/10 text-2xl leading-none hover:bg-white/20" aria-label="बंद करें">×</button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2" onClick={(e) => e.stopPropagation()}>
            <img src={cur.url} alt={cur.alt || cur.caption || title} className="max-h-full max-w-full select-none object-contain" />
            {n > 1 && (
              <>
                <button type="button" onClick={() => go(-1)} className="absolute left-2 top-1/2 h-12 w-12 -translate-y-1/2 rounded-full bg-white/15 text-3xl hover:bg-white/30" aria-label="पिछली फोटो">‹</button>
                <button type="button" onClick={() => go(1)} className="absolute right-2 top-1/2 h-12 w-12 -translate-y-1/2 rounded-full bg-white/15 text-3xl hover:bg-white/30" aria-label="अगली फोटो">›</button>
              </>
            )}
          </div>
          <p className="min-h-[3rem] p-4 text-center text-sm text-gray-200" onClick={(e) => e.stopPropagation()}>{cur.caption}</p>
        </div>
      )}
    </>
  );
}
