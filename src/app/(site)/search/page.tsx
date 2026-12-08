import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { SearchScreen } from "@/screens/search-screen";
import { buildSiteCatalogSnapshot } from "@/lib/site-content";
import { listPublicPlaylists } from "@/lib/repositories/playlists";
import { createContentReader } from "@/data/content-reader";
import type { SearchHit } from "@/data/shared";
import { buildPageMetadata } from "@/lib/seo/metadata";

/**
 * /search — internal search console (`noindex, follow` per SEO best practice).
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.search as Record<string, string>;
  return buildPageMetadata({
    title: "جستجو",
    description: ui.sub_fa ?? ui.sub_en,
    canonical: "/search",
    noIndex: true,
    follow: true,
  });
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = Array.isArray(params.q) ? params.q[0] ?? "" : params.q ?? "";
  let hits: SearchHit[] = [];
  if (query.trim()) {
    const [snapshot, publicPlaylists] = await Promise.all([
      buildSiteCatalogSnapshot(),
      listPublicPlaylists(),
    ]);
    hits = createContentReader({ ...snapshot, publicPlaylists }).searchByte(query);
  }
  return (
    <Suspense
      fallback={
        <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
          <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
            LOADING…
          </p>
        </div>
      }
    >
      <SearchScreen hits={hits} searchedQuery={query} />
    </Suspense>
  );
}
