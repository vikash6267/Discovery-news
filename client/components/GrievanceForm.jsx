"use client";
import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { API_URL } from "@/lib/site";
import { Honeypot, useFormStart } from "./SpamFields";

const TYPES = [
  ["content", "खबर / कंटेंट से जुड़ी शिकायत"],
  ["correction", "गलत तथ्य – सुधार की माँग"],
  ["copyright", "कॉपीराइट"],
  ["privacy", "निजता / व्यक्तिगत जानकारी"],
  ["other", "अन्य"],
];
const fmt = (d) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

/** Online complaint form. On success the reference number + acknowledgement + decision deadline are shown. */
export default function GrievanceForm() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const started = useFormStart();

  const submit = async (e) => {
    e.preventDefault();
    const data = { ...Object.fromEntries(new FormData(e.currentTarget)), startedAt: started.current };
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/public/grievances`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || "शिकायत दर्ज नहीं हो पाई");
      setDone({ ...j, email: data.email });
    } catch (err) {
      toast.error(err.message);
    }
    setBusy(false);
  };

  if (done) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-5 text-green-900 sm:p-7">
        <p className="text-xl font-extrabold">आपकी शिकायत दर्ज हो गई ✓</p>
        <div className="mt-4 rounded-lg bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">संदर्भ संख्या (Reference No.)</p>
          <p className="select-all text-2xl font-extrabold tracking-wide text-red-600">{done.reference}</p>
        </div>
        <ul className="mt-4 space-y-1.5 text-sm">
          <li>📥 शिकायत प्राप्ति: <b>{fmt(done.receivedAt)}</b></li>
          <li>✅ पावती (Acknowledgement): <b>{fmt(done.acknowledgedAt)}</b> – स्वतः जारी, 24 घंटे की सीमा के भीतर</li>
          <li>⏳ निर्णय की अंतिम तिथि: <b>{fmt(done.decisionDueAt)}</b> (15 दिन)</li>
        </ul>
        <p className="mt-4 text-sm">इस संदर्भ संख्या को सुरक्षित रखें। स्थिति देखने के लिए संदर्भ संख्या और आपका ईमेल (<b>{done.email}</b>) चाहिए। ईमेल सेवा चालू होने पर पावती आपके ईमेल पर भी भेजी जाती है।</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/track-complaint" className="rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white hover:bg-black">शिकायत की स्थिति देखें</Link>
          <button onClick={() => setDone(null)} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-gray-800 ring-1 ring-gray-300 hover:bg-gray-100">नई शिकायत दर्ज करें</button>
        </div>
      </div>
    );
  }

  const field = "w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 outline-none focus:border-red-600";
  const label = "mb-1 block text-sm font-bold text-gray-700";
  return (
    <form onSubmit={submit} className="relative space-y-4">
      <Honeypot />
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className={label}>नाम *</span><input name="name" required maxLength={120} className={field} /></label>
        <label><span className={label}>ईमेल *</span><input name="email" type="email" required maxLength={160} className={field} /></label>
        <label><span className={label}>मोबाइल (वैकल्पिक)</span><input name="phone" type="tel" maxLength={20} className={field} /></label>
        <label>
          <span className={label}>शिकायत का प्रकार *</span>
          <select name="type" defaultValue="content" className={field}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
      </div>
      <label className="block"><span className={label}>संबंधित खबर / पेज का लिंक (यदि हो)</span><input name="contentUrl" type="url" maxLength={500} placeholder="https://www.mpupdate.com/..." className={field} /></label>
      <label className="block"><span className={label}>विषय *</span><input name="subject" required maxLength={200} className={field} /></label>
      <label className="block"><span className={label}>शिकायत का विवरण * (कम से कम 20 अक्षर)</span><textarea name="description" required minLength={20} maxLength={5000} rows={6} className={field} /></label>
      <p className="text-xs text-gray-500">आपकी जानकारी केवल शिकायत के निस्तारण के लिए उपयोग होगी और सार्वजनिक नहीं की जाएगी। शिकायत की पावती तुरंत मिलती है और निर्णय 15 दिनों के भीतर दिया जाता है।</p>
      <button disabled={busy} className="rounded-lg bg-red-600 px-8 py-2.5 font-bold text-white hover:bg-black disabled:opacity-60">{busy ? "दर्ज हो रही है…" : "शिकायत दर्ज करें"}</button>
    </form>
  );
}
