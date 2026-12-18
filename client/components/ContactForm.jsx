"use client";
import { useState } from "react";
import toast from "react-hot-toast";
import { FaPhoneAlt, FaWhatsapp } from "react-icons/fa";
import { API_URL, ADVERTISE_PHONE, WHATSAPP_NUMBER } from "@/lib/site";
import { Honeypot, useFormStart } from "./SpamFields";

/** Contact / advertise enquiry. topic = "contact" | "advertise". Protected by honeypot + time trap + server rate limit. */
export default function ContactForm({ topic = "contact" }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const started = useFormStart();
  const adWaHref = WHATSAPP_NUMBER
    ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("नमस्कार MP Update, मुझे विज्ञापन के बारे में जानकारी चाहिए।")}`
    : "";

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = { ...Object.fromEntries(new FormData(form)), topic, startedAt: started.current };
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/contact/create`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || "भेजा नहीं जा सका");
      toast.success("धन्यवाद! हम जल्द संपर्क करेंगे।");
      setSent(true);
      form.reset();
    } catch (err) {
      toast.error(err.message);
    }
    setBusy(false);
  };

  const field = "w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 outline-none focus:border-red-600";
  if (sent) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-green-800">
        <p className="text-lg font-extrabold">आपका संदेश मिल गया ✓</p>
        <p className="mt-1 text-sm">हमारी टीम जल्द ही आपसे संपर्क करेगी।</p>
        <button onClick={() => setSent(false)} className="mt-3 text-sm font-bold underline">एक और संदेश भेजें</button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="relative space-y-3">
      {topic === "advertise" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-white px-3.5 py-2.5 text-sm">
          <div className="flex items-center gap-2 font-bold text-gray-800">
            <FaPhoneAlt className="text-red-600" />
            <span>सीधे संपर्क करें:</span>
            <a href={`tel:${ADVERTISE_PHONE}`} className="text-red-600 hover:underline">{ADVERTISE_PHONE}</a>
          </div>
          {adWaHref && (
            <a href={adWaHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700">
              <FaWhatsapp size={14} /> WhatsApp पर संपर्क करें
            </a>
          )}
        </div>
      )}
      <Honeypot />
      <input name="name" required maxLength={120} placeholder={topic === "advertise" ? "आपका / कंपनी का नाम" : "आपका नाम"} className={field} />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="email" type="email" required maxLength={160} placeholder="ईमेल" className={field} />
        <input name="phone" type="tel" maxLength={20} placeholder="मोबाइल (वैकल्पिक)" className={field} />
      </div>
      <input name="location" required maxLength={120} placeholder="शहर / जिला" className={field} />
      <textarea name="message" required rows={5} maxLength={4000} placeholder={topic === "advertise" ? "विज्ञापन की जानकारी – कहाँ, कब और किस बजट में?" : "आपका संदेश"} className={field} />
      <button disabled={busy} className="rounded-lg bg-red-600 px-8 py-2.5 font-bold text-white hover:bg-black disabled:opacity-60">
        {busy ? "भेजा जा रहा है…" : "संदेश भेजें"}
      </button>
    </form>
  );
}
