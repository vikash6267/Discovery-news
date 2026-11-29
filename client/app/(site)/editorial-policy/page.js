import PolicyPage, { policyMeta } from "@/components/PolicyPage";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("editorial-policy", "Editorial Policy", "MP Update की संपादकीय नीति।");

export default function Page() {
  return (
    <PolicyPage slug="editorial-policy" title="Editorial Policy">
    </PolicyPage>
  );
}
