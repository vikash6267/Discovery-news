import PolicyPage, { policyMeta } from "@/components/PolicyPage";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("copyright-policy", "Copyright Policy", "MP Update की कॉपीराइट नीति।");

export default function Page() {
  return (
    <PolicyPage slug="copyright-policy" title="Copyright Policy">
    </PolicyPage>
  );
}
