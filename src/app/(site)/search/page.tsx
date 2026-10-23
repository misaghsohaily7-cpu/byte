import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { SearchScreen } from "@/screens/search-screen";
import { buildSiteSnapshot } from "@/lib/site-content";
import { createContentReader } from "@/data/content-reader";
import type { SearchHit } from "@/data/shared";

/**
 * /search — GREP.BYTE, real server route shell (R2 Batch D).
 * Metadata + canonical are server-rendered; the live console hydrates
 * inside as a client component (query state stays in the URL ?q=).
 * useSearchParams needs the Suspense boundary for static prerendering.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.search as Record<string, string>;
  const description = ui.sub_fa ?? ui.sub_en ?? "";
  return {
    title: "جستجو",
    description,
    alternates: { canonical: "/search" },
    openGraph: { title: "جستجو | BYTE", description, url: "/search" },
  };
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
    hits = createContentReader(await buildSiteSnapshot()).searchByte(query);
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
