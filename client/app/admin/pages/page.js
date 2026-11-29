"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";
import "react-quill/dist/quill.snow.css";
import { api } from "@/lib/admin";
import { PageTitle, Card, Btn, Field, inputCls } from "@/components/admin/ui";

const Quill = dynamic(() => import("react-quill"), { ssr: false, loading: () => <p className="p-4 text-gray-500">एडिटर लोड हो रहा है…</p> });

/** Write / publish the About & policy pages. Nothing is public until "प्रकाशित" is switched on. */
export default function PagesAdmin() {
  const [pages, setPages] = useState([]);
  const [slug, setSlug] = useState("");
  const [f, setF] = useState({ title: "", body: "", published: false });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { pages } = await api("/staff/pages");
    setPages(pages);
    return pages;
  }, []);
  useEffect(() => { load().then((p) => p[0] && pick(p[0], p)); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (p) => { setSlug(p.slug); setF({ title: p.title, body: p.body || "", published: !!p.published }); };

  const save = async (published) => {
    setBusy(true);
    try {
      await api(`/staff/pages/${slug}`, { method: "PUT", body: { ...f, published } });
      toast.success(published ? "पेज प्रकाशित हो गया" : "ड्राफ्ट सेव हो गया (अभी सार्वजनिक नहीं)");
      setF((s) => ({ ...s, published }));
      load();
    } catch (e) { toast.error(e.message); }
    setBusy(false);
  };

  return (
    <div>
      <PageTitle>About & Policy पेज</PageTitle>
      <p className="mb-4 rounded-lg bg-yellow-50 p-3 text-sm font-semibold text-yellow-800">कानूनी / तथ्यात्मक जानकारी सत्यापित होने के बाद ही “प्रकाशित करें” दबाएँ। प्रकाशित न होने तक वेबसाइट पर सिर्फ “पृष्ठ तैयार किया जा रहा है” लिखा दिखता है।</p>
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <Card>
          <h2 className="mb-2 font-extrabold">पेज</h2>
          <div className="flex flex-col gap-1">
            {pages.map((p) => (
              <button key={p.slug} onClick={() => pick(p)} className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-semibold ${slug === p.slug ? "bg-red-600 text-white" : "hover:bg-gray-100"}`}>
                <span>{p.title}</span>
                <span className={`rounded-full px-2 text-[11px] font-bold ${p.published ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}>{p.published ? "लाइव" : "ड्राफ्ट"}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card className="space-y-3">
          <Field label="शीर्षक"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></Field>
          <Field label="पेज की सामग्री">
            <div className="rounded-lg bg-white">
              <Quill theme="snow" value={f.body} onChange={(v) => setF((s) => ({ ...s, body: v }))} style={{ minHeight: 280 }}
                modules={{ toolbar: [[{ header: [2, 3, false] }], ["bold", "italic", "underline"], [{ list: "ordered" }, { list: "bullet" }], ["blockquote", "link"], ["clean"]] }} />
            </div>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Btn color="gray" disabled={busy} onClick={() => save(false)}>ड्राफ्ट सेव करें</Btn>
            <Btn disabled={busy} onClick={() => save(true)}>{f.published ? "अपडेट करके प्रकाशित रखें" : "प्रकाशित करें"}</Btn>
            {f.published && <Btn color="gray" disabled={busy} onClick={() => save(false)}>वेबसाइट से हटाएँ</Btn>}
            <a href={`/${slug}`} target="_blank" className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-bold text-white">पेज देखें</a>
          </div>
        </Card>
      </div>
    </div>
  );
}
