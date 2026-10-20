import type { Metadata } from "next";
import { Suspense } from "react";
import { UI, getProducts } from "@/data";
import { ShopScreen } from "@/screens/shop-screen";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";

/**
 * /shop — THE PANTRY shelf, real server route (R2 Batch C).
 * generateStaticParams is not needed (one page); ISR revalidates every
 * 60s. The CollectionPage + ItemList JSON-LD is rendered SERVER-SIDE
 * with REAL de-hashed URLs (the legacy client version emitted dead
 * hash-style shop links). Published-only filter unchanged; the
 * product cards hydrate with the vertical filter as URL state.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.shop as Record<string, string>;
  return {
    title: ui.title_fa,
    description: ui.sub_fa ?? ui.sub_en,
    alternates: { canonical: "/shop" },
    openGraph: {
      title: `${ui.title_fa} | BYTE`,
      description: ui.sub_fa ?? ui.sub_en,
      url: "/shop",
    },
  };
}

export default async function ShopPage() {
  /* published-only — same filter the shelf renders (R3-M: now served from
     PostgreSQL via the repository layer, same contract) */
  const products = await getProducts();
  const ui = UI.shop as Record<string, string>;

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: ui.title_fa,
    inLanguage: "fa",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: products.length,
      itemListElement: products.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          name: p.name_fa,
          description: p.blurb_fa,
          /* R5a item 2: real detail URLs — the dead #anchor era is over */
          url: `https://byte.food/shop/${p.slug}`,
        },
      })),
    },
  };
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: ui.title_fa, url: "/shop" },
    ],
    "https://byte.food",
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
      {/* ?vertical= filter is read via useSearchParams — Suspense boundary
          for static prerendering (same pattern as /recipes, /tools/dough) */}
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
            <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
              LOADING…
            </p>
          </div>
        }
      >
        <ShopScreen />
      </Suspense>
    </>
  );
}
