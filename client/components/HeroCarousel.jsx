"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FaStar, FaArrowRight, FaChevronLeft, FaChevronRight } from "react-icons/fa";

/** Big "टॉप स्टोरी" slider: photo, two-colour headline, place | date and a "पढ़ें पूरी खबर" button. Supports touch & mouse drag. */
export default function HeroCarousel({ slides }) {
  const [i, setI] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const n = slides.length;

  const boxRef = useRef(null);
  const startX = useRef(0);
  const startY = useRef(0);
  const axis = useRef(null); // "x" | "y" | null
  const active = useRef(false);
  const moved = useRef(false);
  const latestDragX = useRef(0);

  useEffect(() => {
    if (n < 2 || dragging) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6000);
    return () => clearInterval(t);
  }, [n, i, dragging]);

  const prev = useCallback(() => setI((x) => (x - 1 + n) % n), [n]);
  const next = useCallback(() => setI((x) => (x + 1) % n), [n]);

  const begin = (x, y) => {
    if (n < 2) return;
    active.current = true;
    moved.current = false;
    axis.current = null;
    startX.current = x;
    startY.current = y;
    latestDragX.current = 0;
  };

  const move = (x, y) => {
    if (!active.current) return;
    const dx = x - startX.current;
    const dy = y - startY.current;
    if (!axis.current) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      axis.current = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      if (axis.current === "x") setDragging(true);
    }
    if (axis.current !== "x") return;
    moved.current = true;
    latestDragX.current = dx;
    setDragX(dx);
  };

  const end = () => {
    if (!active.current) return;
    active.current = false;
    const dx = latestDragX.current;
    const threshold = Math.min(60, (boxRef.current?.clientWidth || 320) * 0.15);
    if (axis.current === "x") {
      if (dx <= -threshold) next();
      else if (dx >= threshold) prev();
    }
    axis.current = null;
    latestDragX.current = 0;
    setDragging(false);
    setDragX(0);
    if (moved.current) {
      setTimeout(() => { moved.current = false; }, 50);
    }
  };

  if (!n) return null;

  return (
    <div>
      <div
        ref={boxRef}
        className="group relative touch-pan-y select-none overflow-hidden rounded-2xl bg-neutral-900 shadow-lg"
        onTouchStart={(e) => e.touches[0] && begin(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchMove={(e) => {
          if (!e.touches[0]) return;
          move(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchEnd={end}
        onTouchCancel={end}
        onMouseDown={(e) => { if (e.button === 0) begin(e.clientX, e.clientY); }}
        onMouseMove={(e) => move(e.clientX, e.clientY)}
        onMouseUp={end}
        onMouseLeave={end}
        onClickCapture={(e) => {
          if (moved.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div
          className={`flex ${dragging ? "" : "transition-transform duration-300 ease-out"}`}
          style={{ transform: `translate3d(calc(-${i * 100}% + ${dragX}px), 0, 0)` }}
        >
          {slides.map((s, idx) => {
            const words = s.title.split(" ");
            const cut = Math.max(Math.ceil(words.length / 2), 1);
            const first = words.slice(0, cut).join(" ");
            const second = words.slice(cut).join(" ");
            return (
              <div key={s._id} className="relative w-full shrink-0">
                <Link href={`/${s.slug}`} aria-label={s.title} draggable={false} className="block">
                  <img
                    src={s.img}
                    alt={s.title}
                    draggable={false}
                    fetchPriority={idx === 0 ? "high" : undefined}
                    className="h-56 w-full object-cover sm:h-[28rem] lg:h-[32rem]"
                    onError={(e) => {
                      if (e.currentTarget.src !== s.fallback) e.currentTarget.src = s.fallback;
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10" />
                </Link>

                <span className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white shadow sm:left-5 sm:top-5 sm:px-3 sm:py-1.5 sm:text-sm">
                  <FaStar className="text-yellow-300" /> टॉप स्टोरी
                </span>

                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-7">
                  <Link href={`/${s.slug}`} draggable={false}>
                    <h2 className="line-clamp-2 max-w-5xl text-base font-extrabold leading-tight text-white drop-shadow sm:text-2xl lg:text-3xl">
                      {first} {second && <span className="text-yellow-400">{second}</span>}
                    </h2>
                  </Link>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 sm:mt-3 sm:gap-3">
                    <p className="text-[11px] font-semibold text-white sm:text-sm">
                      {s.location && <>{s.location} <span className="mx-1.5 text-white/60">|</span></>}
                      {s.date}
                    </p>
                    <Link href={`/${s.slug}`} draggable={false} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow hover:bg-red-700 sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-sm">
                      पढ़ें पूरी खबर <FaArrowRight />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {n > 1 && (
          <>
            <button
              type="button"
              aria-label="पिछली खबर"
              onClick={(e) => { e.stopPropagation(); prev(); }}
              className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/50 p-2 text-white opacity-0 transition hover:bg-red-600 group-hover:opacity-100 sm:grid"
            >
              <FaChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="अगली खबर"
              onClick={(e) => { e.stopPropagation(); next(); }}
              className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/50 p-2 text-white opacity-0 transition hover:bg-red-600 group-hover:opacity-100 sm:grid"
            >
              <FaChevronRight size={16} />
            </button>
          </>
        )}
      </div>

      {n > 1 && (
        <div className="mt-2 flex justify-center gap-2 sm:mt-3">
          {slides.map((_, k) => (
            <button key={k} aria-label={`स्लाइड ${k + 1}`} onClick={() => setI(k)} className={`h-2.5 rounded-full transition-all ${k === i ? "w-6 bg-red-600" : "w-2.5 bg-gray-300 hover:bg-gray-400"}`} />
          ))}
        </div>
      )}
    </div>
  );
}
