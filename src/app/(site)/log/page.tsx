import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { buildSiteCatalogSnapshot } from "@/lib/site-content";
import { articleSearchText, matchesSearchTerms } from "@/lib/public-content-filters";
import { LogScreen } from "@/screens/log-screen";
import { PlaylistShelf } from "@/components/retro/playlist-shelf";
import { listPublicPlaylists } from "@/lib/repositories/playlists";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, resolveListingSeoState } from "@/lib/seo/metadata";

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

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const ui = UI.log as Record<string, string>;
  const sp = await searchParams;
  const listingSeo = resolveListingSeoState("/log", sp, [
    "vertical",
    "q",
    "tag",
    "author",
    "reading",
    "sort",
    "type",
    "pageSize",
    "page-size",
  ]);
  return buildPageMetadata({
    title: "مجله",
    description: ui.sub_fa ?? ui.sub_en,
    fallbackDescription:
      "مجموعه یادداشت‌ها و مقاله‌های علمی آشپزی، تخمیر، نانوایی و فرهنگ غذای مدرن در بایت.",
    canonical: listingSeo.canonical,
    noIndex: listingSeo.noIndex,
  });
}

export default async function LogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  /* SEO1c — ItemList of published notes from the shared public snapshot,
     newest first, through the single @/lib/seo/jsonld source. */
  const [snapshot, params, logPlaylists] = await Promise.all([
    buildSiteCatalogSnapshot(),
    searchParams,
    listPublicPlaylists("log"),
  ]);
  const { articles } = snapshot;
  const query = Array.isArray(params.q) ? params.q[0] ?? "" : params.q ?? "";
  const tagsBySlug = new Map(snapshot.tags.map((tag) => [tag.slug, tag]));
  const articleSearchMatches = query.trim()
    ? articles.filter((article) => matchesSearchTerms(articleSearchText(article, tagsBySlug), query)).map((article) => article.slug)
    : undefined;
  const listLd = buildItemListJsonLd(
    articles.map((a) => ({ name: a.title_fa, url: `/log/${a.slug}`, image: a.cover })),
    SITE_URL,
    { name: "BYTE — مجله | The Byte Log" },
  );
  const collectionLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "مجله | BYTE",
    description:
      "مقاله‌ها و یادداشت‌های علمی آشپزی، تخمیر، رطوبت خمیر و فرهنگ غذای مدرن در بایت.",
    url: "/log",
    baseUrl: SITE_URL,
    mainEntity: listLd,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "مجله", url: "/log" },
    ],
    SITE_URL,
  );
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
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
      <PlaylistShelf slot="log" playlists={logPlaylists} />
    </>
  );
}
