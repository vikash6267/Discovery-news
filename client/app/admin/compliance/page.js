"use client";
import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import toast from "react-hot-toast";
import "react-quill/dist/quill.snow.css";
import { api } from "@/lib/admin";
import { PageTitle, Card, Btn, Field, Empty, inputCls } from "@/components/admin/ui";

const Quill = dynamic(() => import("react-quill"), { ssr: false, loading: () => <p className="p-2 text-gray-500">एडिटर लोड हो रहा है…</p> });

const BLOCKS = [
  { key: "grievanceOfficer", title: "Grievance Officer", help: "नियुक्ति और सत्यापन के बाद ही भरें – सत्यापित (verified) करने पर ही वेबसाइट पर दिखेगा।", fields: [["name", "पूरा नाम *"], ["designation", "पदनाम *"], ["email", "आधिकारिक ईमेल *"], ["phone", "संपर्क नंबर"], ["address", "पता"]] },
  { key: "srb", title: "Self-Regulatory Body (SRB)", help: "सदस्यता वास्तव में मिलने के बाद ही भरें और सत्यापित करें।", fields: [["name", "संस्था का नाम *"], ["membershipRef", "सदस्यता संख्या / प्रमाण *"], ["contact", "संपर्क / ईमेल *"], ["website", "वेबसाइट"], ["appealDetails", "अपील की जानकारी"]] },
  { key: "contactInfo", title: "Contact Us पेज की जानकारी", help: "ईमेल / फोन / पता सत्यापित होने पर ही प्रकाशित होगा।", fields: [["name", "नाम"], ["designation", "पदनाम"], ["organization", "संस्था / समूह"], ["email", "ईमेल *"], ["phone", "फोन"], ["address", "पता"]] },
];

function BlockEditor({ block, value, onSaved }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const save = async (verified) => {
    try {
      const { settings } = await api("/staff/settings", { method: "PUT", body: { [block.key]: { ...v, verified } } });
      toast.success(verified ? "सत्यापित करके वेबसाइट पर प्रकाशित" : "सेव हुआ (वेबसाइट पर नहीं दिख रहा)");
      onSaved(settings);
    } catch (e) { toast.error(e.message); }
  };
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-extrabold">{block.title}</h2>
        <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${v?.verified ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}>{v?.verified ? "वेबसाइट पर प्रकाशित" : "प्रकाशित नहीं"}</span>
      </div>
      <p className="text-sm text-gray-500">{block.help}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {block.fields.map(([k, l]) => (
          <Field key={k} label={l}>
            {k === "address" || k === "appealDetails" ? <textarea rows={2} value={v?.[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={inputCls} /> : <input value={v?.[k] || ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={inputCls} />}
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn color="gray" onClick={() => save(false)}>सेव करें (प्रकाशित न करें)</Btn>
        <Btn onClick={() => save(true)}>सत्यापित है – वेबसाइट पर प्रकाशित करें</Btn>
        {v?.verified && <Btn color="gray" onClick={() => save(false)}>वेबसाइट से हटाएँ</Btn>}
      </div>
    </Card>
  );
}

export default function ComplianceAdmin() {
  const [settings, setSettings] = useState(null);
  const [reports, setReports] = useState([]);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    setSettings((await api("/staff/settings")).settings);
    setReports((await api("/staff/reports")).reports);
  }, []);
  useEffect(() => { load().catch((e) => toast.error(e.message)); }, [load]);

  const generate = async () => {
    try { const { report } = await api("/staff/reports/generate", { method: "POST", body: { month } }); toast.success("आँकड़े शिकायतों से तैयार हो गए"); setOpen(report); load(); } catch (e) { toast.error(e.message); }
  };
  const saveReport = async (published) => {
    try { const { report } = await api(`/staff/reports/${open.month}`, { method: "PUT", body: { title: open.title, narrative: open.narrative, published } }); toast.success(published ? "रिपोर्ट प्रकाशित हो गई" : "रिपोर्ट सेव हुई"); setOpen(report); load(); } catch (e) { toast.error(e.message); }
  };

  if (!settings) return <Empty>लोड हो रहा है…</Empty>;
  return (
    <div className="space-y-5">
      <PageTitle>Compliance (अनुपालन)</PageTitle>
      <p className="rounded-lg bg-yellow-50 p-3 text-sm font-semibold text-yellow-800">जब तक कोई जानकारी सत्यापित नहीं है, वह वेबसाइट पर नहीं दिखती। नाम, पद या SRB सदस्यता का कोई काल्पनिक / अस्थायी विवरण न डालें।</p>

      {BLOCKS.map((b) => <BlockEditor key={b.key} block={b} value={settings[b.key]} onSaved={setSettings} />)}

      <Card className="space-y-3">
        <h2 className="font-extrabold">मासिक Compliance रिपोर्ट</h2>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="महीना"><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={inputCls} /></Field>
          <Btn onClick={generate}>शिकायतों से आँकड़े तैयार करें</Btn>
        </div>
        <div className="divide-y">
          {reports.length === 0 && <Empty>अभी कोई रिपोर्ट नहीं</Empty>}
          {reports.map((r) => (
            <button key={r.month} onClick={() => setOpen(r)} className="flex w-full flex-wrap items-center justify-between gap-2 py-2 text-left hover:bg-gray-50">
              <span className="font-bold">{r.title || r.month} <span className="text-xs font-normal text-gray-500">(प्राप्त {r.stats?.received ?? 0}, निस्तारित {r.stats?.resolved ?? 0})</span></span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.published ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}>{r.published ? "प्रकाशित" : "ड्राफ्ट"}</span>
            </button>
          ))}
        </div>
        {open && (
          <div className="space-y-3 rounded-xl border p-3">
            <p className="font-extrabold">{open.month}</p>
            <p className="text-sm text-gray-600">प्राप्त {open.stats?.received} · समय पर पावती {open.stats?.acknowledgedInTime} · निस्तारित {open.stats?.resolved} · अस्वीकृत {open.stats?.rejected} · लंबित {open.stats?.pending} · औसत {open.stats?.avgResolutionDays} दिन</p>
            <Field label="शीर्षक"><input value={open.title || ""} onChange={(e) => setOpen({ ...open, title: e.target.value })} className={inputCls} /></Field>
            <Field label="विवरण / टिप्पणी (संपादित करें)">
              <div className="rounded-lg bg-white"><Quill theme="snow" value={open.narrative || ""} onChange={(v) => setOpen((s) => ({ ...s, narrative: v }))} style={{ minHeight: 160 }} /></div>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn color="gray" onClick={() => saveReport(undefined)}>सेव करें</Btn>
              <Btn onClick={() => saveReport(true)}>{open.published ? "आँकड़े अपडेट करके प्रकाशित रखें" : "प्रकाशित करें"}</Btn>
              {open.published && <Btn color="gray" onClick={() => saveReport(false)}>वेबसाइट से हटाएँ</Btn>}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
