import Link from "next/link";
import SectionTitle from "@/components/SectionTitle";
import GrievanceForm from "@/components/GrievanceForm";
import { buildMeta } from "@/lib/seo";

export const metadata = buildMeta({ title: "File a Complaint – शिकायत दर्ज करें", description: "MP Update की किसी खबर या कंटेंट के बारे में ऑनलाइन शिकायत दर्ज करें। संदर्भ संख्या और पावती तुरंत मिलती है।", path: "/file-a-complaint" });

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle as="h1">शिकायत दर्ज करें</SectionTitle>
      <div className="rounded-xl bg-white p-5 shadow-sm sm:p-7">
        <GrievanceForm />
      </div>
      <p className="mt-4 text-center text-sm text-gray-600">
        पहले की शिकायत की स्थिति जानने के लिए <Link href="/track-complaint" className="font-bold text-red-600 underline">यहाँ देखें</Link> · <Link href="/grievance-redressal-policy" className="font-bold text-red-600 underline">शिकायत निवारण नीति</Link>
      </p>
    </div>
  );
}
