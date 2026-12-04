// English link (slug) for a story, even when the title is in Hindi:
// the title is translated to English (Google Translate) and turned into a clean link, e.g.
// "तेजस्वी यादव से छिन सकती है कुर्सी" -> "tejashwi-yadav-may-lose-the-chair".
// If translation is not possible (no internet / limit reached), the admin falls back to a Hinglish link.
const MAX = 85; // server keeps up to 90 (room for -2, -3)

const toSlug = (text) => {
  const s = String(text || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // é -> e
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "") // don't -> dont
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (s.length <= MAX) return s;
  return s.slice(0, MAX).replace(/-[^-]*$/, ""); // do not cut a word in half
};

async function translate(text) {
  const key = process.env.GOOGLE_TRANSLATE_KEY; // optional: the paid, official API (more reliable)
  const ctl = AbortSignal.timeout(5000);
  if (key) {
    const r = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text, target: "en", format: "text" }),
      signal: ctl,
    });
    const j = await r.json();
    return j?.data?.translations?.[0]?.translatedText || "";
  }
  const r = await fetch(
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=" + encodeURIComponent(text),
    { signal: ctl }
  );
  if (!r.ok) throw new Error(`translate ${r.status}`);
  const j = await r.json();
  return (j?.[0] || []).map((x) => x?.[0] || "").join("");
}

const cache = new Map(); // same title typed again -> no new request

// GET /staff/slug?title=...  ->  { english, slug }
exports.englishSlug = async (req, res) => {
  const title = String(req.query.title || "").trim().slice(0, 300);
  if (!title) return res.json({ success: true, english: "", slug: "" });
  try {
    let english = cache.get(title);
    if (english === undefined) {
      // already English? no need to translate
      english = /[ऀ-ॿ]/.test(title) ? await translate(title) : title;
      if (cache.size > 500) cache.clear();
      cache.set(title, english);
    }
    res.json({ success: true, english, slug: toSlug(english) });
  } catch (e) {
    res.status(502).json({ success: false, message: "अनुवाद नहीं हो पाया – " + e.message });
  }
};
