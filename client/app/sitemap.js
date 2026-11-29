import { getSlugs, getMenu, getStories, getPolicyPage, getReports } from "@/lib/api";
import { buildSections, divisionsOf } from "@/lib/news";
import { SITE_URL } from "@/lib/site";

export const revalidate = 600;

export default async function sitemap() {
  const POLICY = ["about-us", "editorial-policy", "grievance-redressal-policy", "terms-and-conditions", "copyright-policy", "correction-retraction-policy", "advertise-with-us"];
  const [slugs, menu, stories, policyPages, reports] = await Promise.all([getSlugs(), getMenu(), getStories(), Promise.all(POLICY.map(getPolicyPage)), getReports()]);
  const now = new Date();
  return [
    { url: SITE_URL, lastModified: now, changeFrequency: "hourly", priority: 1 },
    ...buildSections(menu).map((s) => ({ url: `${SITE_URL}${s.href}`, lastModified: now, changeFrequency: "hourly", priority: 0.8 })),
    ...divisionsOf(menu).map((d) => ({ url: `${SITE_URL}/category/${d._id}`, lastModified: now, changeFrequency: "hourly", priority: 0.7 })),
    ...["/web-stories", "/video", "/live-tv", "/contact-us", "/grievance-officer", "/file-a-complaint", "/compliance-reports"].map((p) => ({ url: `${SITE_URL}${p}`, lastModified: now, changeFrequency: "daily", priority: 0.5 })),
    ...POLICY.filter((_, i) => policyPages[i]).map((p) => ({ url: `${SITE_URL}/${p}`, lastModified: now, priority: 0.4 })), // only published pages
    ...reports.map((r) => ({ url: `${SITE_URL}/compliance-reports/${r.month}`, lastModified: r.publishedAt || now, priority: 0.3 })),
    ...stories.map((s) => ({ url: `${SITE_URL}/web-stories/${s._id}`, lastModified: s.updatedAt || now, priority: 0.5 })),
    ...slugs.map((n) => ({ url: `${SITE_URL}/${n.slug}`, lastModified: n.updatedAt || n.publish || n.createdAt, changeFrequency: "daily", priority: 0.7 })),
  ];
}
