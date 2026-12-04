"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { api, uploadEach } from "@/lib/admin";

/*
 * WordPress-style media library.
 *   <MediaLibrary modal modes={["insert","gallery","featured"]} onDone={(items, settings, mode) => …} onClose={…} />
 *   <MediaLibrary mode="manage" />            (the "मीडिया लाइब्रेरी" page)
 *
 * Left menu (modal): खबर में फोटो डालें / गैलरी बनाएँ / मुख्य फोटो (Featured) / लिंक से डालें
 * Tabs: फाइल अपलोड करें | मीडिया लाइब्रेरी      Filters: महीना, सबकी / मेरी अपलोड, सर्च
 * Right side: photo details (title, alt, caption, description – saved automatically), where it is used, link, delete,
 *             and for "insert": alignment, size and link settings.
 */

const MODES = {
  insert: { label: "खबर में फोटो डालें", button: "खबर में डालें", multi: true },
  gallery: { label: "गैलरी बनाएँ", button: "गैलरी में जोड़ें", multi: true },
  featured: { label: "मुख्य फोटो (Featured)", button: "मुख्य फोटो सेट करें", multi: false },
  manage: { label: "मीडिया लाइब्रेरी", button: "", multi: false },
};
const SIZES = [
  [100, "पूरी (Full)"],
  [75, "बड़ी (Large)"],
  [50, "मध्यम (Medium)"],
  [25, "छोटी (Thumbnail)"],
];
const ALIGNS = [
  ["", "कोई नहीं"],
  ["img-left", "बाएँ"],
  ["img-center", "बीच में"],
  ["img-right", "दाएँ"],
];
const MONTHS = ["जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
const monthLabel = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const kb = (b) => (!b ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const fmt = (d) => (d ? new Date(d).toLocaleDateString("hi-IN", { day: "numeric", month: "long", year: "numeric" }) : "");
const sel = "rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-blue-600";
const inp = "w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-blue-600";

export default function MediaLibrary({ modal = false, mode: startMode = "manage", modes, onDone, onClose, title = "" }) {
  const [mode, setMode] = useState(startMode === "manage" || !modes ? startMode : modes.includes(startMode) ? startMode : modes[0]);
  const [tab, setTab] = useState("library"); // upload | library | url
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [months, setMonths] = useState([]);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [month, setMonth] = useState("");
  const [mine, setMine] = useState("");
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState([]); // selected urls (order of clicking)
  const [current, setCurrent] = useState(null); // item shown on the right
  const [progress, setProgress] = useState(null);
  const [drag, setDrag] = useState(false);
  const [settings, setSettings] = useState({ layout: "", size: 100, link: "", customLink: "" });
  const [urlForm, setUrlForm] = useState({ url: "", alt: "", caption: "" });
  const fileRef = useRef(null);
  const cfg = MODES[mode];

  const load = useCallback(
    async (p = 1, keep = false) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ page: p, limit: 60, ...(q ? { q } : {}), ...(month ? { month } : {}), ...(mine ? { mine: 1 } : {}) });
        const d = await api(`/staff/media?${qs}`);
        setItems((cur) => (keep ? [...cur, ...d.items] : d.items));
        setTotal(d.total);
        setMonths(d.months || []);
        setPage(p);
      } catch (e) {
        toast.error(e.message);
      }
      setLoading(false);
    },
    [q, month, mine]
  );

  useEffect(() => {
    const t = setTimeout(() => load(1), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  // Esc closes the modal
  useEffect(() => {
    if (!modal) return;
    const k = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [modal, onClose]);

  const upload = async (files) => {
    const list = [...(files || [])].filter((f) => f.type.startsWith("image/"));
    if (!list.length) return toast.error("सिर्फ फोटो (JPG, PNG, WEBP) चुनें");
    setProgress({ done: 0, total: list.length });
    const { images, failed } = await uploadEach(list, (done, t) => setProgress({ done, total: t }));
    setProgress(null);
    if (failed.length) toast.error(`${failed.length} फोटो अपलोड नहीं हुई: ${failed[0]}`, { duration: 6000 });
    if (!images.length) return;
    toast.success(`${images.length} फोटो अपलोड हो गई`);
    setTab("library");
    setQ("");
    setMonth("");
    await load(1);
    const urls = images.map((i) => i.url);
    setPicked(cfg.multi ? urls : urls.slice(0, 1));
    setCurrent({ ...images[0], title: "", alt: "", caption: "", description: "", createdAt: new Date().toISOString() });
  };

  const click = (it, e) => {
    setCurrent(it);
    if (mode === "manage") return setPicked([it.url]);
    setPicked((cur) => {
      if (!cfg.multi) return [it.url];
      if (cur.includes(it.url)) return e.shiftKey || e.ctrlKey || e.metaKey || mode === "gallery" || cur.length > 1 ? cur.filter((u) => u !== it.url) : cur;
      return mode === "gallery" || e.ctrlKey || e.metaKey || e.shiftKey ? [...cur, it.url] : [it.url];
    });
  };

  // keep the item in the grid in step with the details form
  const patchItem = (url, patch) => {
    setItems((cur) => cur.map((i) => (i.url === url ? { ...i, ...patch } : i)));
    setCurrent((c) => (c && c.url === url ? { ...c, ...patch } : c));
  };
  const saveField = async (k, v) => {
    if (!current) return;
    try {
      const d = await api("/staff/media", { method: "PUT", body: { url: current.url, [k]: v } });
      patchItem(current.url, { ...d.item, fromStory: false });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const remove = async () => {
    if (!current) return;
    if (!window.confirm("यह फोटो हमेशा के लिए हटा दी जाएगी (वापस नहीं आएगी)। आगे बढ़ें?")) return;
    try {
      await api(`/staff/media?url=${encodeURIComponent(current.url)}`, { method: "DELETE" });
      toast.success("फोटो हटा दी गई");
      setItems((cur) => cur.filter((i) => i.url !== current.url));
      setPicked((p) => p.filter((u) => u !== current.url));
      setTotal((t) => t - 1);
      setCurrent(null);
    } catch (e) {
      toast.error(e.message, { duration: 6000 });
    }
  };

  const chosen = picked.map((u) => items.find((i) => i.url === u) || (current?.url === u ? current : { url: u })).filter(Boolean);
  const done = () => {
    const link = settings.link === "file" ? "file" : settings.link === "custom" ? settings.customLink.trim() : "";
    if (settings.link === "custom" && !/^https?:\/\//.test(link)) return toast.error("कस्टम लिंक https:// से शुरू होना चाहिए");
    onDone?.(chosen, { layout: settings.layout, size: settings.size, link }, mode);
  };
  const doneUrl = () => {
    if (!/^https?:\/\/\S+$/.test(urlForm.url.trim())) return toast.error("सही फोटो लिंक डालें (https://…)");
    onDone?.([{ url: urlForm.url.trim(), alt: urlForm.alt, caption: urlForm.caption, public_id: "external" }], { layout: settings.layout, size: settings.size, link: "" }, mode === "manage" ? "insert" : mode);
  };

  /* ------------------------------------------------------------------ UI */
  const body = (
    <div className={`flex min-h-0 flex-1 flex-col bg-white ${modal ? "" : "rounded-xl shadow-sm"}`}>
      {/* title + tabs */}
      <div className="flex items-center justify-between border-b px-4 pt-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-extrabold sm:text-xl">{tab === "url" ? "लिंक से फोटो डालें" : cfg.label}</h2>
          {tab !== "url" && (
            <div className="mt-2 flex gap-1 text-sm">
              {[["upload", "फाइल अपलोड करें"], ["library", "मीडिया लाइब्रेरी"]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px rounded-t-md border px-3 py-2 font-semibold ${tab === k ? "border-gray-300 border-b-white bg-white text-gray-900" : "border-transparent text-blue-700 hover:text-blue-900"}`}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
        {modal && (
          <button type="button" onClick={onClose} className="ml-3 h-9 w-9 shrink-0 self-start rounded-full text-2xl leading-none text-gray-500 hover:bg-gray-100 hover:text-black" aria-label="बंद करें">×</button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* ---------- main area ---------- */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {tab === "url" ? (
            <div className="max-w-xl space-y-3 p-5">
              <label className="block text-sm font-bold">फोटो का लिंक (URL)<input value={urlForm.url} onChange={(e) => setUrlForm((f) => ({ ...f, url: e.target.value }))} className={`${inp} mt-1`} placeholder="https://…" /></label>
              {/^https?:\/\/\S+$/.test(urlForm.url.trim()) && <img src={urlForm.url.trim()} alt="" className="max-h-56 rounded border object-contain" />}
              <label className="block text-sm font-bold">कैप्शन<input value={urlForm.caption} onChange={(e) => setUrlForm((f) => ({ ...f, caption: e.target.value }))} className={`${inp} mt-1`} /></label>
              <label className="block text-sm font-bold">Alt text<input value={urlForm.alt} onChange={(e) => setUrlForm((f) => ({ ...f, alt: e.target.value }))} className={`${inp} mt-1`} /></label>
            </div>
          ) : tab === "upload" ? (
            <div
              onDragOver={(e) => (e.preventDefault(), setDrag(true))}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => (e.preventDefault(), setDrag(false), upload(e.dataTransfer.files))}
              className={`m-4 flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center sm:m-5 ${drag ? "border-blue-600 bg-blue-50" : "border-gray-300"}`}
            >
              {progress ? (
                <>
                  <p className="text-lg font-bold">अपलोड हो रही है… {progress.done}/{progress.total}</p>
                  <span className="h-2 w-64 overflow-hidden rounded-full bg-gray-200"><span className="block h-full bg-blue-600 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></span>
                </>
              ) : (
                <>
                  <p className="text-xl font-bold text-gray-800">अपलोड करने के लिए फाइलें यहाँ छोड़ें</p>
                  <p className="text-sm text-gray-500">या</p>
                  <button type="button" onClick={() => fileRef.current?.click()} className="rounded-md border border-blue-600 px-5 py-2 font-semibold text-blue-700 hover:bg-blue-50">फाइलें चुनें</button>
                  <p className="text-xs text-gray-500">अधिकतम फाइल साइज़: 12 MB • JPG / PNG / WEBP • एक साथ कई फोटो • अपने आप छोटी और तेज़ हो जाती हैं</p>
                </>
              )}
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
            </div>
          ) : (
            <>
              {/* filters */}
              <div className="flex flex-wrap items-end gap-3 border-b bg-gray-50/60 px-4 py-3 sm:px-5">
                <label className="text-xs font-semibold text-gray-600">
                  महीने से छाँटें
                  <select value={month} onChange={(e) => setMonth(e.target.value)} className={`${sel} mt-1 block`}>
                    <option value="">सभी तारीखें</option>
                    {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  किसकी अपलोड
                  <select value={mine} onChange={(e) => setMine(e.target.value)} className={`${sel} mt-1 block`}>
                    <option value="">सभी फोटो</option>
                    <option value="1">मेरी अपलोड</option>
                  </select>
                </label>
                <label className="ml-auto w-full text-xs font-semibold text-gray-600 sm:w-56">
                  मीडिया में खोजें
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="नाम, कैप्शन, alt…" className={`${inp} mt-1`} />
                </label>
              </div>

              {/* grid */}
              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                {loading && !items.length ? (
                  <p className="p-6 text-center text-gray-500">लोड हो रहा है…</p>
                ) : !items.length ? (
                  <div className="p-10 text-center text-gray-500">
                    कोई फोटो नहीं मिली। <button type="button" onClick={() => setTab("upload")} className="font-bold text-blue-700 underline">फोटो अपलोड करें</button>
                  </div>
                ) : (
                  <>
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7">
                      {items.map((it) => {
                        const n = picked.indexOf(it.url);
                        const on = n >= 0;
                        return (
                          <li key={it.url}>
                            <button
                              type="button"
                              onClick={(e) => click(it, e)}
                              title={it.title}
                              className={`group relative block aspect-square w-full overflow-hidden rounded bg-gray-100 outline-none ${on ? "ring-4 ring-blue-600 ring-offset-1" : current?.url === it.url ? "ring-2 ring-gray-400" : "hover:ring-2 hover:ring-gray-300"}`}
                            >
                              <img src={it.url} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.opacity = 0.25)} />
                              <span className="absolute inset-x-0 bottom-0 truncate bg-white/90 px-1.5 py-1 text-left text-[11px] font-medium text-gray-800">{it.title || "फोटो"}</span>
                              {on && (
                                <span className="absolute right-1 top-1 flex h-6 min-w-6 items-center justify-center rounded bg-blue-600 px-1 text-xs font-bold text-white shadow">
                                  {cfg.multi && picked.length > 1 ? n + 1 : "✓"}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="mt-4 text-center text-sm text-gray-500">
                      {items.length} / {total} फोटो दिख रही हैं
                      {items.length < total && (
                        <button type="button" disabled={loading} onClick={() => load(page + 1, true)} className="ml-3 rounded-md border border-blue-600 px-4 py-1.5 font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">
                          {loading ? "लोड हो रहा है…" : "और फोटो लोड करें"}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* ---------- right: details + display settings ---------- */}
        {tab !== "url" && (
          <aside className="max-h-[45vh] shrink-0 overflow-y-auto border-t bg-gray-50 p-4 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0">
            {current ? (
              <Details key={current.url} item={current} onSave={saveField} onDelete={remove} />
            ) : (
              <p className="text-sm text-gray-500">{mode === "manage" ? "किसी फोटो पर क्लिक करें – उसकी जानकारी (Title, Alt, Caption) यहाँ दिखेगी और बदल सकेंगे।" : "फोटो चुनें। Ctrl दबाकर क्लिक करने से एक साथ कई फोटो चुनी जा सकती हैं।"}</p>
            )}
            {mode === "insert" && (
              <DisplaySettings settings={settings} setSettings={setSettings} />
            )}
          </aside>
        )}
        {tab === "url" && mode === "insert" && (
          <aside className="shrink-0 border-t bg-gray-50 p-4 lg:w-80 lg:border-l lg:border-t-0">
            <DisplaySettings settings={settings} setSettings={setSettings} noLink />
          </aside>
        )}
      </div>

      {/* footer */}
      {mode !== "manage" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-white px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 text-sm text-gray-600">
            {tab !== "url" && picked.length > 0 && (
              <>
                <span className="font-semibold">{picked.length} चुनी गई</span>
                <div className="flex -space-x-2 overflow-hidden">
                  {chosen.slice(0, 6).map((c) => <img key={c.url} src={c.url} alt="" className="h-8 w-8 rounded border-2 border-white object-cover" />)}
                </div>
                <button type="button" onClick={() => setPicked([])} className="text-red-600 underline">हटाएँ</button>
              </>
            )}
          </div>
          {tab === "url" ? (
            <button type="button" onClick={doneUrl} className="rounded-md bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700">{mode === "featured" ? "मुख्य फोटो सेट करें" : mode === "gallery" ? "गैलरी में जोड़ें" : "खबर में डालें"}</button>
          ) : (
            <button type="button" disabled={!picked.length} onClick={done} className="rounded-md bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300">
              {cfg.button}{cfg.multi && picked.length > 1 ? ` (${picked.length})` : ""}
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (!modal) return body;

  return (
    <div className="fixed inset-0 z-[120] flex bg-black/70 p-0 sm:p-4 lg:p-8" onClick={onClose}>
      <div className="mx-auto flex h-full w-full max-w-[1400px] overflow-hidden bg-white shadow-2xl sm:rounded-lg" onClick={(e) => e.stopPropagation()}>
        {/* left menu like WordPress (Actions) */}
        {modes && modes.length > 0 && (
          <nav className="hidden w-52 shrink-0 border-r bg-gray-50 py-4 md:block">
            <p className="px-4 pb-2 text-xs font-bold uppercase tracking-wide text-gray-500">क्या करना है</p>
            {modes.map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); setTab((t) => (t === "url" ? "library" : t)); if (!MODES[m].multi) setPicked((p) => p.slice(0, 1)); }} className={`block w-full px-4 py-2 text-left text-sm ${mode === m && tab !== "url" ? "bg-white font-bold text-gray-900 shadow-sm" : "text-blue-700 hover:bg-white"}`}>
                {MODES[m].label}
              </button>
            ))}
            <hr className="mx-4 my-3" />
            <button type="button" onClick={() => setTab("url")} className={`block w-full px-4 py-2 text-left text-sm ${tab === "url" ? "bg-white font-bold text-gray-900 shadow-sm" : "text-blue-700 hover:bg-white"}`}>लिंक (URL) से डालें</button>
          </nav>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* mobile: mode switcher */}
          {modes && modes.length > 1 && (
            <div className="flex gap-1 overflow-x-auto border-b bg-gray-50 px-2 py-1.5 md:hidden">
              {[...modes, "url"].map((m) => (
                <button key={m} type="button" onClick={() => (m === "url" ? setTab("url") : (setMode(m), setTab((t) => (t === "url" ? "library" : t))))} className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${(m === "url" ? tab === "url" : mode === m && tab !== "url") ? "bg-blue-600 text-white" : "bg-white text-blue-700"}`}>
                  {m === "url" ? "लिंक से" : MODES[m].label}
                </button>
              ))}
            </div>
          )}
          {body}
        </div>
      </div>
    </div>
  );
}

/* -------- right side: "फोटो की जानकारी" (Attachment details) -------- */
function Details({ item, onSave, onDelete }) {
  const [f, setF] = useState({ title: item.title || "", alt: item.alt || "", caption: item.caption || "", description: item.description || "" });
  const [used, setUsed] = useState(null);
  const [saved, setSaved] = useState("");
  const blur = (k) => async () => {
    if ((item[k] || "") === f[k]) return;
    await onSave(k, f[k]);
    setSaved(k);
    setTimeout(() => setSaved(""), 1500);
  };
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const field = (k, label, el = "input", hint) => (
    <label className="block text-xs font-semibold text-gray-700">
      <span className="flex justify-between">{label}{saved === k && <span className="text-green-600">✓ सेव</span>}</span>
      {el === "textarea" ? <textarea rows={2} value={f[k]} onChange={set(k)} onBlur={blur(k)} className={`${inp} mt-1`} /> : <input value={f[k]} onChange={set(k)} onBlur={blur(k)} className={`${inp} mt-1`} />}
      {hint && <span className="mt-0.5 block font-normal text-gray-500">{hint}</span>}
    </label>
  );

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">फोटो की जानकारी</p>
      <div className="flex gap-3">
        <img src={item.url} alt="" className="h-24 w-24 shrink-0 rounded border bg-white object-contain" />
        <div className="min-w-0 text-xs leading-5 text-gray-600">
          <p className="truncate font-bold text-gray-900" title={item.title}>{item.title || "फोटो"}</p>
          <p>{fmt(item.createdAt)}</p>
          {item.bytes ? <p>{kb(item.bytes)}</p> : null}
          {item.width ? <p>{item.width} × {item.height} पिक्सल</p> : null}
          {item.fromStory && <p className="text-amber-700">पुरानी खबर से</p>}
          <button type="button" onClick={async () => setUsed((await api(`/staff/media/usage?url=${encodeURIComponent(item.url)}`)).stories)} className="text-blue-700 underline">कहाँ लगी है?</button>
        </div>
      </div>
      {used && (
        <div className="rounded border bg-white p-2 text-xs">
          {used.length ? (
            <ul className="space-y-1">
              {used.map((s) => <li key={s._id}><a href={`/admin/news/${s._id}`} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">{s.title}</a></li>)}
            </ul>
          ) : (
            <p className="text-gray-500">अभी किसी खबर में नहीं लगी।</p>
          )}
        </div>
      )}
      {field("alt", "Alt text (Google के लिए)", "textarea", "फोटो में क्या दिख रहा है – एक छोटा वाक्य। खाली हो तो कैप्शन / शीर्षक इस्तेमाल होगा।")}
      {field("title", "शीर्षक (Title)")}
      {field("caption", "कैप्शन", "textarea")}
      {field("description", "विवरण (Description)", "textarea")}
      <label className="block text-xs font-semibold text-gray-700">
        फाइल का लिंक
        <div className="mt-1 flex gap-1">
          <input readOnly value={item.url} className={`${inp} text-[11px]`} onFocus={(e) => e.target.select()} />
          <button type="button" onClick={() => navigator.clipboard?.writeText(item.url).then(() => toast.success("लिंक कॉपी हो गया"))} className="shrink-0 rounded-md border px-2 text-xs font-semibold hover:bg-white">कॉपी</button>
        </div>
      </label>
      <div className="flex gap-3 text-xs">
        <a href={item.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">पूरी फोटो देखें</a>
        <button type="button" onClick={onDelete} className="text-red-600 underline">हमेशा के लिए हटाएँ</button>
      </div>
    </div>
  );
}

/* -------- "Attachment display settings" for inserting into the story -------- */
function DisplaySettings({ settings, setSettings, noLink = false }) {
  const set = (k) => (e) => setSettings((s) => ({ ...s, [k]: k === "size" ? Number(e.target.value) : e.target.value }));
  return (
    <div className="mt-5 space-y-2 border-t pt-4">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">खबर में कैसे दिखे</p>
      <label className="flex items-center justify-between gap-2 text-xs font-semibold text-gray-700">
        जगह (Align)
        <select value={settings.layout} onChange={set("layout")} className={sel}>
          {ALIGNS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      {!noLink && (
        <label className="flex items-center justify-between gap-2 text-xs font-semibold text-gray-700">
          लिंक (Link to)
          <select value={settings.link} onChange={set("link")} className={sel}>
            <option value="">कोई नहीं</option>
            <option value="file">पूरी फोटो</option>
            <option value="custom">कस्टम लिंक</option>
          </select>
        </label>
      )}
      {!noLink && settings.link === "custom" && <input value={settings.customLink} onChange={set("customLink")} placeholder="https://…" className={inp} />}
      <label className="flex items-center justify-between gap-2 text-xs font-semibold text-gray-700">
        साइज़ (Size)
        <select value={settings.size} onChange={set("size")} className={sel}>
          {SIZES.map(([v, l]) => <option key={v} value={v}>{l} – {v}%</option>)}
        </select>
      </label>
      <p className="text-[11px] text-gray-500">डालने के बाद भी फोटो पर क्लिक करके किनारे खींचकर साइज़ बदल सकते हैं।</p>
    </div>
  );
}
