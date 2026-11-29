import Link from "next/link";
import SectionTitle from "@/components/SectionTitle";
import { getReports } from "@/lib/api";
import { buildMeta } from "@/lib/seo";

export const revalidate = 300;
export const metadata = buildMeta({ title: "Monthly Compliance Reports", description: "MP Update की मासिक अनुपालन (compliance) रिपोर्ट – प्राप्त और निस्तारित शिकायतों का विवरण।", path: "/compliance-reports" });

export default async function Page() {
  const reports = await getReports();
  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle as="h1">Monthly Compliance Reports</SectionTitle>
      {reports.length === 0 && <p className="rounded-xl bg-white p-8 text-center text-gray-500 shadow-sm">अभी कोई मासिक रिपोर्ट प्रकाशित नहीं हुई है।</p>}
      <div className="space-y-3">
        {reports.map((r) => (
          <Link key={r.month} href={`/compliance-reports/${r.month}`} className="flex items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm transition hover:shadow-md">
            <div>
              <p className="font-extrabold">{r.title || r.month}</p>
              <p className="text-sm text-gray-500">प्राप्त: {r.stats?.received ?? 0} · निस्तारित: {r.stats?.resolved ?? 0} · लंबित: {r.stats?.pending ?? 0}</p>
            </div>
            <span className="font-bold text-red-600">देखें →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
