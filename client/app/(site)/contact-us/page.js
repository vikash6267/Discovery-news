import SectionTitle from "@/components/SectionTitle";
import ContactForm from "@/components/ContactForm";
import SocialIcons from "@/components/SocialIcons";
import { getCompliance } from "@/lib/api";
import { buildMeta } from "@/lib/seo";
import { OFFICIAL_CONTACT } from "@/lib/site";

export const revalidate = 120;
export const metadata = buildMeta({ title: "Contact Us", description: "MP Update से संपर्क करें – खबर भेजें, सुझाव दें या सवाल पूछें।", path: "/contact-us" });

export default async function ContactPage() {
  const { contact } = await getCompliance();
  const info = {
    name: contact?.name || OFFICIAL_CONTACT.name,
    designation: contact?.designation || OFFICIAL_CONTACT.designation,
    organization: contact?.organization || OFFICIAL_CONTACT.organization,
    phone: contact?.phone || OFFICIAL_CONTACT.phone,
    email: contact?.email || OFFICIAL_CONTACT.email,
    address: contact?.address || "",
  };

  return (
    <div className="mx-auto max-w-2xl">
      <SectionTitle as="h1">Contact Us</SectionTitle>
      <div className="rounded-xl bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 grid gap-1.5 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
          {info.name && <p className="text-base font-extrabold text-gray-900">{info.name}</p>}
          {(info.designation || info.organization) && (
            <p className="font-semibold text-gray-600">
              {[info.designation, info.organization].filter(Boolean).join(" · ")}
            </p>
          )}
          {info.phone && (
            <p>📞 <a className="font-bold text-red-600 hover:underline" href={`tel:${info.phone}`}>{info.phone}</a></p>
          )}
          {info.email && (
            <p>✉ <a className="font-bold text-red-600 hover:underline" href={`mailto:${info.email}`}>{info.email}</a></p>
          )}
          {info.address && <p>📍 {info.address}</p>}
        </div>
        <ContactForm topic="contact" />
        <div className="mt-6 border-t border-gray-100 pt-4">
          <p className="mb-2 text-sm font-bold text-gray-600">सोशल मीडिया पर भी जुड़ें</p>
          <SocialIcons />
        </div>
      </div>
    </div>
  );
}
