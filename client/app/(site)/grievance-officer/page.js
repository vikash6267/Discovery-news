import Link from "next/link";
import SectionTitle from "@/components/SectionTitle";
import { getCompliance } from "@/lib/api";
import { buildMeta } from "@/lib/seo";

export const revalidate = 120;
export const metadata = buildMeta({ title: "Grievance Officer", description: "MP Update के Grievance Officer का विवरण और शिकायत निवारण की जानकारी।", path: "/grievance-officer" });

const Row = ({ k, v, href }) => v ? (
  <div className="grid gap-1 border-b border-gray-100 py-3 last:border-0 sm:grid-cols-[200px_1fr]">
    <dt className="text-sm font-bold text-gray-500">{k}</dt>
    <dd className="font-semibold">{href ? <a href={href} className="text-red-600 underline">{v}</a> : v}</dd>
  </div>
) : null;

export default async function Page() {
  // Only blocks the publisher has VERIFIED in the admin panel are returned by the API.
  const { officer, srb } = await getCompliance();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SectionTitle as="h1">Grievance Officer</SectionTitle>

      <section className="rounded-xl bg-white p-5 shadow-sm sm:p-7">
        {officer ? (
          <dl>
            <Row k="नाम" v={officer.name} />
            <Row k="पदनाम" v={officer.designation} />
            <Row k="आधिकारिक ईमेल" v={officer.email} href={`mailto:${officer.email}`} />
            <Row k="संपर्क नंबर" v={officer.phone} href={officer.phone ? `tel:${officer.phone}` : undefined} />
            <Row k="पता" v={officer.address} />
          </dl>
        ) : (
          <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-5 text-gray-600">
            <p className="font-bold text-gray-800">Grievance Officer का विवरण सत्यापन के बाद यहाँ प्रकाशित किया जाएगा।</p>
            <p className="mt-1 text-sm">तब तक आप ऑनलाइन फॉर्म से शिकायत दर्ज कर सकते हैं – उसकी पावती और संदर्भ संख्या तुरंत मिलती है।</p>
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/file-a-complaint" className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-black">शिकायत दर्ज करें</Link>
          <Link href="/track-complaint" className="rounded-full bg-gray-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-600">शिकायत की स्थिति</Link>
          <Link href="/grievance-redressal-policy" className="rounded-full bg-gray-200 px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-300">शिकायत निवारण नीति</Link>
        </div>
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm sm:p-7">
        <h2 className="mb-2 text-lg font-extrabold">निस्तारण की समय-सीमा</h2>
        <ul className="list-disc space-y-1 pl-5 text-gray-700">
          <li>शिकायत की पावती: प्राप्ति के <b>24 घंटे</b> के भीतर (ऑनलाइन फॉर्म पर तुरंत, स्वतः)।</li>
          <li>शिकायत पर निर्णय: प्राप्ति के <b>15 दिन</b> के भीतर।</li>
        </ul>
      </section>

      {srb && (
        <section className="rounded-xl bg-white p-5 shadow-sm sm:p-7">
          <h2 className="mb-2 text-lg font-extrabold">Self-Regulatory Body (SRB) और अपील</h2>
          <dl>
            <Row k="संस्था का नाम" v={srb.name} />
            <Row k="संपर्क" v={srb.contact} />
            <Row k="वेबसाइट" v={srb.website} href={srb.website} />
            <Row k="अपील की जानकारी" v={srb.appealDetails} />
          </dl>
        </section>
      )}
    </div>
  );
}
