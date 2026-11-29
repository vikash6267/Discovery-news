import Link from "next/link";
import PolicyPage, { policyMeta } from "@/components/PolicyPage";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("grievance-redressal-policy", "Grievance Redressal Policy", "शिकायत निवारण नीति – शिकायत कैसे दर्ज करें और निस्तारण की प्रक्रिया।");

export default function Page() {
  return (
    <PolicyPage slug="grievance-redressal-policy" title="Grievance Redressal Policy">
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/file-a-complaint" className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-black">शिकायत दर्ज करें</Link>
        <Link href="/track-complaint" className="rounded-full bg-gray-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-600">शिकायत की स्थिति देखें</Link>
        <Link href="/grievance-officer" className="rounded-full bg-gray-200 px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-300">Grievance Officer</Link>
      </div>
    </PolicyPage>
  );
}
