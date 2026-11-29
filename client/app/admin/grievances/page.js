"use client";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api } from "@/lib/admin";
import { PageTitle, Card, Btn, Empty, Field, inputCls } from "@/components/admin/ui";

const STATUS = {
  acknowledged: ["पावती जारी", "bg-blue-100 text-blue-700"],
  in_review: ["जाँच जारी", "bg-yellow-100 text-yellow-800"],
  resolved: ["निस्तारित", "bg-green-100 text-green-700"],
  rejected: ["अस्वीकृत", "bg-red-100 text-red-700"],
  escalated: ["उच्च स्तर पर", "bg-purple-100 text-purple-700"],
};
const TABS = [["open", "खुली"], ["overdue", "समय-सीमा पार"], ["resolved", "निस्तारित"], ["rejected", "अस्वीकृत"], ["all", "सभी"]];
const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

function Badge({ s }) {
  const [l, c] = STATUS[s] || [s, "bg-gray-100"];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${c}`}>{l}</span>;
}

export default function GrievancesPage() {
  const [tab, setTab] = useState("open");
  const [q, setQ] = useState("");
  const [data, setData] = useState({ grievances: [], total: 0 });
  const [stats, setStats] = useState(null);
  const [open, setOpen] = useState(null); // selected grievance (full)
  const [form, setForm] = useState({ status: "in_review", note: "", publicNote: "", decision: "" });

  const load = useCallback(async () => {
    try {
      setData(await api(`/staff/grievances?status=${tab}&q=${encodeURIComponent(q)}&limit=30`));
      setStats((await api("/staff/grievance-stats")).stats);
    } catch (e) { toast.error(e.message); }
  }, [tab, q]);
  useEffect(() => { load(); }, [load]);

  const view = async (id) => {
    try {
      const { grievance } = await api(`/staff/grievances/${id}`);
      setOpen(grievance);
      setForm({ status: grievance.status === "acknowledged" ? "in_review" : grievance.status, note: "", publicNote: "", decision: grievance.decision || "" });
    } catch (e) { toast.error(e.message); }
  };
  const save = async (e) => {
    e.preventDefault();
    try {
      const { grievance } = await api(`/staff/grievances/${open._id}`, { method: "PUT", body: form });
      toast.success("शिकायत अपडेट हो गई");
      setOpen(grievance); setForm({ ...form, note: "", publicNote: "" });
      load();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <div>
      <PageTitle>शिकायतें (Grievances)</PageTitle>
      <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">नियम: पावती 24 घंटे में (फॉर्म भरते ही स्वतः जारी होती है) और निर्णय 15 दिन में। निर्णय लिखे बिना शिकायत बंद नहीं होगी; निर्णय शिकायतकर्ता को ट्रैकिंग पेज और ईमेल पर दिखता है।</p>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["कुल", stats?.total, "text-gray-800"], ["खुली", stats?.open, "text-yellow-600"], ["समय-सीमा पार", stats?.overdue, "text-red-600"], ["निस्तारित", stats?.resolved, "text-green-600"]].map(([l, v, c]) => (
          <Card key={l}><p className="text-xs font-semibold text-gray-500">{l}</p><p className={`text-3xl font-extrabold ${c}`}>{v ?? "–"}</p></Card>
        ))}
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1">
            {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm font-bold ${tab === k ? "bg-red-600 text-white" : "text-gray-600 hover:text-red-600"}`}>{l}</button>)}
          </div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="संदर्भ संख्या / नाम / ईमेल…" className={`${inputCls} max-w-xs`} />
        </div>
        {data.grievances.length === 0 && <Empty>कोई शिकायत नहीं</Empty>}
        <div className="divide-y">
          {data.grievances.map((g) => (
            <button key={g._id} onClick={() => view(g._id)} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-gray-50">
              <div className="min-w-0">
                <p className="font-bold">{g.reference} · {g.subject}</p>
                <p className="text-xs text-gray-500">{g.name} · {fmt(g.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                {g.decisionOverdue && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">समय-सीमा पार</span>}
                {!g.closedAt && !g.decisionOverdue && g.dueInHours != null && <span className="text-xs font-semibold text-gray-500">{Math.max(Math.round(g.dueInHours / 24), 0)} दिन शेष</span>}
                <Badge s={g.status} />
              </div>
            </button>
          ))}
        </div>
      </Card>

      {open && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-3" onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xl font-extrabold">{open.reference}</p><Badge s={open.status} /></div>
              <button onClick={() => setOpen(null)} className="text-2xl leading-none text-gray-400 hover:text-black">×</button>
            </div>
            <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
              <div><dt className="inline text-gray-500">नाम: </dt><dd className="inline font-semibold">{open.name}</dd></div>
              <div><dt className="inline text-gray-500">ईमेल: </dt><dd className="inline font-semibold">{open.email}</dd></div>
              <div><dt className="inline text-gray-500">मोबाइल: </dt><dd className="inline font-semibold">{open.phone || "—"}</dd></div>
              <div><dt className="inline text-gray-500">प्रकार: </dt><dd className="inline font-semibold">{open.type}</dd></div>
              <div><dt className="inline text-gray-500">प्राप्ति: </dt><dd className="inline font-semibold">{fmt(open.createdAt)}</dd></div>
              <div><dt className="inline text-gray-500">पावती: </dt><dd className="inline font-semibold">{fmt(open.acknowledgedAt)}</dd></div>
              <div className="sm:col-span-2"><dt className="inline text-gray-500">निर्णय की अंतिम तिथि: </dt><dd className={`inline font-bold ${open.decisionOverdue ? "text-red-600" : ""}`}>{fmt(open.decisionDueAt)}</dd></div>
            </dl>
            {open.contentUrl && <p className="mt-2 break-all text-sm"><span className="text-gray-500">लिंक: </span><a className="text-red-600 underline" href={open.contentUrl} target="_blank" rel="noopener noreferrer">{open.contentUrl}</a></p>}
            <p className="mt-3 font-bold">{open.subject}</p>
            <p className="mt-1 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm">{open.description}</p>

            <h3 className="mt-4 font-extrabold">इतिहास</h3>
            <ol className="mt-1 space-y-1.5 border-l-2 border-red-200 pl-3 text-sm">
              {open.history?.map((h, i) => (
                <li key={i}><b>{STATUS[h.status]?.[0] || h.status}</b> · <span className="text-gray-500">{fmt(h.at)}{h.by?.name ? ` · ${h.by.name}` : ""}</span>
                  {h.note && <div className="text-gray-600">आंतरिक: {h.note}</div>}{h.publicNote && <div>सार्वजनिक: {h.publicNote}</div>}</li>
              ))}
            </ol>

            <form onSubmit={save} className="mt-4 space-y-3 rounded-xl border p-3">
              <Field label="नई स्थिति">
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputCls}>
                  {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="शिकायतकर्ता को दिखने वाला नोट (वैकल्पिक)"><input value={form.publicNote} onChange={(e) => setForm({ ...form, publicNote: e.target.value })} className={inputCls} /></Field>
              <Field label="आंतरिक नोट (सिर्फ टीम के लिए)"><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputCls} /></Field>
              {["resolved", "rejected"].includes(form.status) && (
                <Field label="निर्णय * (शिकायतकर्ता को ईमेल और ट्रैकिंग पेज पर दिखेगा)"><textarea rows={3} value={form.decision} onChange={(e) => setForm({ ...form, decision: e.target.value })} className={inputCls} /></Field>
              )}
              <Btn>अपडेट करें</Btn>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
