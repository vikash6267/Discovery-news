"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/admin";
import { inputCls } from "./ui";

/**
 * Tags box like WordPress: type + Enter (or comma) to add, × to remove, and
 * "सबसे ज़्यादा इस्तेमाल हुए टैग में से चुनें" (Choose from the most used tags).
 * `value` stays a comma separated string so the rest of the form does not change.
 */
export default function TagInput({ value, onChange }) {
  const tags = value.split(",").map((t) => t.trim()).filter(Boolean);
  const [text, setText] = useState("");
  const [popular, setPopular] = useState(null);
  const [open, setOpen] = useState(false);

  // the list is loaded the first time it is needed (box opened or something typed)
  useEffect(() => {
    if ((open || text) && !popular) api("/staff/tags/popular").then((d) => setPopular(d.tags || [])).catch(() => setPopular([]));
  }, [open, text, popular]);

  const add = (raw) => {
    const extra = String(raw).split(",").map((t) => t.trim()).filter(Boolean);
    const next = [...tags];
    extra.forEach((t) => !next.some((x) => x.toLowerCase() === t.toLowerCase()) && next.push(t));
    onChange(next.join(", "));
    setText("");
  };
  const remove = (t) => onChange(tags.filter((x) => x !== t).join(", "));
  const typed = text.trim().toLowerCase();
  const suggest = typed && popular ? popular.filter((p) => p.tag.toLowerCase().includes(typed) && !tags.includes(p.tag)).slice(0, 6) : [];

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              if (text.trim()) add(text);
            } else if (e.key === "Backspace" && !text && tags.length) remove(tags[tags.length - 1]);
          }}
          className={inputCls}
          placeholder="टैग लिखें और Enter दबाएँ"
        />
        <button type="button" onClick={() => text.trim() && add(text)} className="shrink-0 rounded-lg border border-gray-300 px-3 text-sm font-semibold hover:bg-gray-50">जोड़ें</button>
      </div>
      {suggest.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {suggest.map((p) => (
            <button key={p.tag} type="button" onClick={() => add(p.tag)} className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700 hover:bg-blue-100">+ {p.tag}</button>
          ))}
        </div>
      )}
      <p className="mt-1 text-xs text-gray-500">कॉमा से अलग करके कई टैग एक साथ डाल सकते हैं।</p>
      {tags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <li key={t} className="flex items-center gap-1 rounded-full bg-gray-100 py-0.5 pl-2.5 pr-1 text-sm">
              {t}
              <button type="button" onClick={() => remove(t)} className="flex h-5 w-5 items-center justify-center rounded-full text-gray-500 hover:bg-red-600 hover:text-white" aria-label={`${t} हटाएँ`}>×</button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} className="mt-2 text-sm text-blue-700 underline">
        सबसे ज़्यादा इस्तेमाल हुए टैग में से चुनें
      </button>
      {open && (
        <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 rounded-lg border bg-gray-50 p-2">
          {popular === null ? (
            <span className="text-xs text-gray-500">लोड हो रहा है…</span>
          ) : popular.length ? (
            popular.map((p) => (
              <button key={p.tag} type="button" onClick={() => add(p.tag)} disabled={tags.includes(p.tag)} className="text-blue-700 hover:underline disabled:text-gray-400 disabled:no-underline" style={{ fontSize: `${Math.min(18, 11 + p.count)}px` }}>
                {p.tag}
              </button>
            ))
          ) : (
            <span className="text-xs text-gray-500">अभी कोई टैग नहीं</span>
          )}
        </div>
      )}
    </div>
  );
}
