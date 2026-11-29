import PolicyPage, { policyMeta } from "@/components/PolicyPage";

export const revalidate = 120;
export const generateMetadata = () => policyMeta("correction-retraction-policy", "Correction & Retraction Policy", "गलती सुधार और खबर वापसी (Retraction) नीति।");

export default function Page() {
  return (
    <PolicyPage slug="correction-retraction-policy" title="Correction & Retraction Policy">
    </PolicyPage>
  );
}
