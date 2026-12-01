"use client";
import { SITE_URL } from "@/lib/site";
import { Card, Field, Btn, inputCls } from "./ui";

const strip = (h = "") => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** One traffic-light line: ok = green, warn = amber. */
const Check = ({ ok, children }) => (
  <li className={`flex gap-2 text-sm ${ok ? "text-green-700" : "text-amber-700"}`}>
    <span>{ok ? "✔" : "●"}</span>
    <span>{children}</span>
  </li>
);

const Counter = ({ n, min, max }) => (
  <span className={`ml-2 text-xs font-bold ${n === 0 ? "text-gray-400" : n >= min && n <= max ? "text-green-600" : "text-amber-600"}`}>{n}/{max}</span>
);

/**
 * SEO block of the news form: meta title, meta description, focus keyword, keywords, canonical,
 * share image and "hide from Google" – with a live Google preview and simple checks.
 * Everything is optional: an empty field falls back to the headline / first lines of the story.
 */
export default function SeoPanel({ f, setF }) {
  const seo = f.seo;
  const set = (k) => (e) => setF((s) => ({ ...s, seo: { ...s.seo, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value } }));

  const body = strip(f.description);
  const title = seo.title || f.title || "खबर का शीर्षक";
  const desc = seo.description || body.slice(0, 160) || "खबर का विवरण यहाँ दिखेगा…";
  const key = (seo.focusKeyword || "").trim().toLowerCase();
  const has = (t) => key && t.toLowerCase().includes(key);
  const keywords = seo.keywords.split(",").map((k) => k.trim()).filter(Boolean);
  const url = `${SITE_URL.replace(/^https?:\/\//, "")} › ${f.slug || "khabar-ka-link"}`;

  const fromTags = () => setF((s) => ({ ...s, seo: { ...s.seo, keywords: s.tags } }));

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-extrabold">SEO – गूगल और सोशल शेयर के लिए</h2>
        <p className="text-sm text-gray-500">सब वैकल्पिक है। खाली छोड़ने पर शीर्षक और खबर की पहली पंक्तियाँ अपने आप इस्तेमाल होती हैं।</p>
      </div>

      {/* Google preview */}
      <div className="rounded-lg border bg-white p-3">
        <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">Google में ऐसा दिखेगा</p>
        <p className="truncate text-xs text-gray-600">{url}</p>
        <p className="truncate text-lg font-semibold leading-snug text-blue-700">{title.slice(0, 70)}</p>
        <p className="line-clamp-2 text-sm text-gray-700">{desc.slice(0, 170)}</p>
      </div>

      <Field label={<>SEO टाइटल (Meta Title)<Counter n={seo.title.length} min={30} max={60} /></>} hint="30–60 अक्षर सबसे अच्छा। खाली = खबर का शीर्षक।">
        <input value={seo.title} onChange={set("title")} maxLength={70} className={inputCls} placeholder={f.title || "खबर का शीर्षक"} />
      </Field>

      <Field label={<>मेटा डिस्क्रिप्शन (Meta Description)<Counter n={seo.description.length} min={110} max={160} /></>} hint="110–160 अक्षर। यही Google और WhatsApp preview में नीचे की लाइन बनती है।">
        <textarea rows={3} value={seo.description} onChange={set("description")} maxLength={200} className={inputCls} placeholder="खबर का सार एक-दो वाक्य में…" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="फोकस कीवर्ड (मुख्य शब्द)" hint="वह एक शब्द/वाक्यांश जिस पर यह खबर Google में आनी चाहिए।">
          <input value={seo.focusKeyword} onChange={set("focusKeyword")} maxLength={60} className={inputCls} placeholder="जैसे: उज्जैन महाकाल" />
        </Field>
        <Field label="सोशल शेयर इमेज का लिंक (वैकल्पिक)" hint="खाली = खबर की पहली फोटो। 1200×630 सबसे अच्छी।">
          <input value={seo.ogImage} onChange={set("ogImage")} className={inputCls} placeholder="https://…jpg" />
        </Field>
      </div>

      <Field label={<>कीवर्ड्स (कॉमा से अलग, अधिकतम 15)<Counter n={keywords.length} min={3} max={15} /></>}>
        <div className="flex gap-2">
          <input value={seo.keywords} onChange={set("keywords")} className={inputCls} placeholder="उज्जैन, महाकाल मंदिर, भस्म आरती" />
          <Btn type="button" color="gray" onClick={fromTags} className="shrink-0">टैग से भरें</Btn>
        </div>
      </Field>

      <details className="rounded-lg bg-gray-50 p-3">
        <summary className="cursor-pointer text-sm font-bold text-gray-700">उन्नत विकल्प</summary>
        <div className="mt-3 space-y-3">
          <Field label="Canonical लिंक" hint="सिर्फ तब भरें जब यह खबर पहले किसी और जगह छपी हो।">
            <input value={seo.canonical} onChange={set("canonical")} className={inputCls} placeholder="https://…" />
          </Field>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={seo.noindex} onChange={set("noindex")} /> इस खबर को Google से छुपाएँ (noindex)
          </label>
        </div>
      </details>

      <ul className="space-y-1 rounded-lg bg-gray-50 p-3">
        <Check ok={(seo.title || f.title).length >= 30 && (seo.title || f.title).length <= 60}>टाइटल 30–60 अक्षर का है ({(seo.title || f.title).length})</Check>
        <Check ok={desc.length >= 110 && desc.length <= 160}>डिस्क्रिप्शन 110–160 अक्षर का है ({desc.length})</Check>
        <Check ok={!!key}>फोकस कीवर्ड तय है</Check>
        {key && <Check ok={has(title)}>फोकस कीवर्ड टाइटल में है</Check>}
        {key && <Check ok={has(desc)}>फोकस कीवर्ड डिस्क्रिप्शन में है</Check>}
        {key && <Check ok={has(body.slice(0, 300))}>फोकस कीवर्ड खबर की शुरुआत में है</Check>}
        <Check ok={keywords.length >= 3}>कम से कम 3 कीवर्ड्स हैं ({keywords.length})</Check>
        <Check ok={f.images.length > 0 || !!seo.ogImage}>शेयर के लिए फोटो है</Check>
      </ul>
    </Card>
  );
}
