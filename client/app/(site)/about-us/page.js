import PolicyPage, { policyMeta } from "@/components/PolicyPage";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("about-us", "About Us", "MP Update के बारे में – हमारा परिचय और उद्देश्य।");

export default function Page() {
  return (
    <PolicyPage slug="about-us" title="About Us">
    </PolicyPage>
  );
}
