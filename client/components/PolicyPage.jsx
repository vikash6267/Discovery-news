import Link from "next/link";
import SectionTitle from "./SectionTitle";
import { getPolicyPage } from "@/lib/api";
import { cleanArticleHtml } from "@/lib/sanitize";
import { buildMeta } from "@/lib/seo";
import { POLICY_LINKS } from "@/lib/site";

export const revalidate = 120;

/** <head> for a policy page – pages without published content are kept out of search results. */
export async function policyMeta(slug, title, description) {
  const page = await getPolicyPage(slug);
  return buildMeta({ title: page?.title || title, description, path: `/${slug}`, noindex: !page });
}

/** Policy / About page. The text comes from the admin panel; until it is published only a neutral notice is shown. */
export default async function PolicyPage({ slug, title, children }) {
  const page = await getPolicyPage(slug);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <article className="min-w-0 rounded-xl bg-white p-5 shadow-sm md:p-8">
        <SectionTitle as="h1">{page?.title || title}</SectionTitle>
        {page ? (
          <div className="article-body" dangerouslySetInnerHTML={{ __html: cleanArticleHtml(page.body) }} />
        ) : (
          <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-gray-600">
            <p className="font-bold text-gray-800">यह पृष्ठ अभी तैयार किया जा रहा है।</p>
            <p className="mt-1 text-sm">जानकारी सत्यापित होने के बाद यहाँ प्रकाशित की जाएगी। किसी भी सवाल के लिए <Link href="/contact-us" className="font-bold text-red-600 underline">संपर्क करें</Link>।</p>
          </div>
        )}
        {children}
        {page?.updatedAt && <p className="mt-6 text-xs text-gray-500">अंतिम अपडेट: {new Date(page.updatedAt).toLocaleDateString("en-GB")}</p>}
      </article>

      <aside className="h-fit rounded-xl bg-white p-4 shadow-sm lg:sticky lg:top-16">
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-red-600">About &amp; Policies</h2>
        <nav className="flex flex-col">
          {POLICY_LINKS.map((l) => (
            <Link key={l.href} href={`${l.href}`} className={`border-b border-gray-100 py-2 text-sm font-semibold last:border-0 hover:text-red-600 ${`/${slug}` === l.href ? "text-red-600" : "text-gray-700"}`}>
              {l.label}
            </Link>
          ))}
        </nav>
      </aside>
    </div>
  );
}
