import Link from "next/link";
import { notFound } from "next/navigation";
import SectionTitle from "@/components/SectionTitle";
import { getReport } from "@/lib/api";
import { cleanArticleHtml } from "@/lib/sanitize";
import { buildMeta } from "@/lib/seo";

export const revalidate = 300;
const TYPE = { content: "कंटेंट", correction: "सुधार", copyright: "कॉपीराइट", privacy: "निजता", other: "अन्य" };

export async function generateMetadata({ params }) {
  const r = await getReport(params.month);
  if (!r) return { title: "Report not found", robots: { index: false } };
  return buildMeta({ title: r.title || `Compliance Report ${r.month}`, description: `MP Update मासिक अनुपालन रिपोर्ट – ${r.month}`, path: `/compliance-reports/${r.month}` });
}

export default async function Page({ params }) {
  const r = await getReport(params.month);
  if (!r) notFound();
  const s = r.stats || {};
  const rows = [
    ["प्राप्त शिकायतें", s.received], ["समय पर पावती", s.acknowledgedInTime], ["निस्तारित", s.resolved],
    ["अस्वीकृत", s.rejected], ["उच्च स्तर पर भेजी गईं", s.escalated], ["लंबित", s.pending], ["औसत निस्तारण (दिन)", s.avgResolutionDays],
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle as="h1">{r.title || `Compliance Report ${r.month}`}</SectionTitle>
      <div className="rounded-xl bg-white p-5 shadow-sm sm:p-7">
        <p className="mb-4 text-sm text-gray-500">अवधि: {r.month} · प्रकाशित: {r.publishedAt ? new Date(r.publishedAt).toLocaleDateString("en-GB") : "—"}</p>
        <table className="w-full text-sm">
          <tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-gray-100"><td className="py-2 text-gray-600">{k}</td><td className="py-2 text-right font-extrabold">{v ?? 0}</td></tr>)}</tbody>
        </table>
        {s.byType && Object.keys(s.byType).length > 0 && (
          <p className="mt-4 text-sm text-gray-600">प्रकार: {Object.entries(s.byType).map(([k, v]) => `${TYPE[k] || k}: ${v}`).join(" · ")}</p>
        )}
        {r.narrative && <div className="article-body mt-6" dangerouslySetInnerHTML={{ __html: cleanArticleHtml(r.narrative) }} />}
      </div>
      <p className="mt-4 text-center"><Link href="/compliance-reports" className="font-bold text-red-600 hover:underline">← सभी रिपोर्ट</Link></p>
    </div>
  );
}
