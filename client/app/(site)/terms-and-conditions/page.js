import PolicyPage, { policyMeta } from "@/components/PolicyPage";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("terms-and-conditions", "Terms & Conditions", "MP Update की वेबसाइट के उपयोग की शर्तें।");

export default function Page() {
  return (
    <PolicyPage slug="terms-and-conditions" title="Terms & Conditions">
    </PolicyPage>
  );
}
