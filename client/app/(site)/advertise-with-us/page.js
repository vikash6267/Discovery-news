import PolicyPage, { policyMeta } from "@/components/PolicyPage";
import ContactForm from "@/components/ContactForm";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("advertise-with-us", "Advertise With Us", "MP Update पर विज्ञापन दें – मध्य प्रदेश के पाठकों तक पहुँचें।");

export default function Page() {
  return (
    <PolicyPage slug="advertise-with-us" title="Advertise With Us">
      <div className="mt-8 rounded-xl bg-gray-50 p-5">
        <h2 className="mb-3 text-lg font-extrabold">विज्ञापन के लिए संपर्क फॉर्म</h2>
        <ContactForm topic="advertise" />
      </div>
    </PolicyPage>
  );
}
