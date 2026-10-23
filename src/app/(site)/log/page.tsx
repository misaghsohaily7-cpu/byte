import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { buildSiteSnapshot } from "@/lib/site-content";
import { articleSearchText, matchesSearchTerms } from "@/lib/public-content-filters";
import { LogScreen } from "@/screens/log-screen";
import { buildItemListJsonLd , serializeJsonLd } from "@/lib/seo/jsonld";

/** Canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

/**
 * /log — THE BYTE LOG directory, real server route (R2 Batch D).
 * Metadata + canonical are server-rendered; the filterable directory
 * hydrates inside. ?vertical/?tag state needs the Suspense boundary
 * for static prerendering. (The /log index was the last legacy holdout
 * from Batch B — it dies with the catch-all here.)
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.log as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: "لاگ",
    description,
    alternates: { canonical: "/log" },
    openGraph: { title: "لاگ | BYTE", description, url: "/log" },
  };
}

export default async function LogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  /* SEO1c — ItemList of published notes from the shared public snapshot,
     newest first, through the single @/lib/seo/jsonld source. */
  const snapshot = await buildSiteSnapshot();
  const { articles } = snapshot;
  const params = await searchParams;
  const query = Array.isArray(params.q) ? params.q[0] ?? "" : params.q ?? "";
  const tagsBySlug = new Map(snapshot.tags.map((tag) => [tag.slug, tag]));
  const articleSearchMatches = query.trim()
    ? articles.filter((article) => matchesSearchTerms(articleSearchText(article, tagsBySlug), query)).map((article) => article.slug)
    : undefined;
  const jsonLd = buildItemListJsonLd(
    articles.map((a) => ({ name: a.title_fa, url: `/log/${a.slug}`, image: a.cover })),
    SITE_URL,
    { name: "BYTE — لاگ | The Byte Log" },
  );
  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      )}
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
            <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
              LOADING…
            </p>
          </div>
        }
      >
        <LogScreen articleSearchMatches={articleSearchMatches} />
      </Suspense>
    </>
  );
}
