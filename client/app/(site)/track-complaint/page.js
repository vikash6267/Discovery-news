import Link from "next/link";
import SectionTitle from "@/components/SectionTitle";
import TrackForm from "@/components/TrackForm";
import { buildMeta } from "@/lib/seo";

export const metadata = buildMeta({ title: "Track Your Complaint – शिकायत की स्थिति", description: "संदर्भ संख्या से अपनी शिकायत की स्थिति देखें।", path: "/track-complaint", noindex: true });

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle as="h1">शिकायत की स्थिति देखें</SectionTitle>
      <div className="rounded-xl bg-white p-5 shadow-sm sm:p-7">
        <TrackForm />
      </div>
      <p className="mt-4 text-center text-sm text-gray-600">नई शिकायत के लिए <Link href="/file-a-complaint" className="font-bold text-red-600 underline">यहाँ क्लिक करें</Link></p>
    </div>
  );
}
