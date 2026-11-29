"use client";
import { useState } from "react";
import toast from "react-hot-toast";
import { API_URL } from "@/lib/site";

const LABEL = { acknowledged: "पावती जारी", in_review: "जाँच जारी है", resolved: "निस्तारित", rejected: "अस्वीकृत", escalated: "उच्च स्तर पर भेजी गई" };
const COLOR = { acknowledged: "bg-blue-100 text-blue-800", in_review: "bg-yellow-100 text-yellow-800", resolved: "bg-green-100 text-green-800", rejected: "bg-red-100 text-red-800", escalated: "bg-purple-100 text-purple-800" };
const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

/** Public complaint tracker – needs the reference number AND the e-mail used while filing. */
export default function TrackForm() {
  const [busy, setBusy] = useState(false);
  const [g, setG] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setG(null);
    try {
      const res = await fetch(`${API_URL}/public/grievances/track`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || "स्थिति नहीं मिली");
      setG(j.grievance);
    } catch (err) {
      toast.error(err.message);
    }
    setBusy(false);
  };

  const field = "w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 outline-none focus:border-red-600";
  return (
    <div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input name="reference" required placeholder="संदर्भ संख्या (MPU-GR-2026-000001)" className={field} />
        <input name="email" type="email" required placeholder="शिकायत में दिया गया ईमेल" className={field} />
        <button disabled={busy} className="rounded-lg bg-red-600 px-6 py-2.5 font-bold text-white hover:bg-black disabled:opacity-60">{busy ? "खोज रहे हैं…" : "स्थिति देखें"}</button>
      </form>

      {g && (
        <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-extrabold">{g.reference}</p>
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${COLOR[g.status] || "bg-gray-100"}`}>{LABEL[g.status] || g.status}</span>
          </div>
          <p className="mt-1 font-semibold text-gray-700">{g.subject}</p>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="text-gray-500">प्राप्ति</dt><dd className="font-bold">{fmt(g.receivedAt)}</dd></div>
            <div><dt className="text-gray-500">पावती</dt><dd className="font-bold">{fmt(g.acknowledgedAt)}</dd></div>
            <div><dt className="text-gray-500">{g.closedAt ? "निस्तारण" : "निर्णय की अंतिम तिथि"}</dt><dd className="font-bold">{fmt(g.closedAt || g.decisionDueAt)}</dd></div>
          </dl>
          {g.decision && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-900"><b>निर्णय:</b> {g.decision}</p>}
          <ol className="mt-4 space-y-2 border-l-2 border-red-200 pl-4">
            {g.timeline.map((t, i) => (
              <li key={i} className="text-sm"><span className="font-bold">{LABEL[t.status] || t.status}</span> · <span className="text-gray-500">{fmt(t.at)}</span><br />{t.note}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
