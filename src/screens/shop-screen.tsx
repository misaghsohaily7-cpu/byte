"use client";

/**
 * /shop — THE PANTRY shelf (CHANGE 2 item 2).
 * Published products only, vertical filter chips on ?vertical= (same
 * URL-as-state contract as /recipes and /log). Cart (P1) is a guest
 * localStorage shelf — still NO checkout: ordering is Phase 3B.
 * The CollectionPage + ItemList JSON-LD is rendered server-side by
 * src/app/shop/page.tsx with REAL de-hashed URLs (R2 Batch C).
 */

import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { ProductCatalog } from "@/components/retro/product-catalog";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { latestContentUpdate } from "@/lib/catalog-last-updated";

export function ShopScreen() {
  const { getProducts } = useContent();
  const { t } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const all = getProducts();
  const lastUpdated = latestContentUpdate(all.map((product) => product.updated_at));

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: t(ui, "title") }]} />
      {/* ---------------- header + filter console ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t(ui, "title")}</h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{t(ui, "sub")}</p>

        </div>
      </section>

      <CatalogStatusStrip kind="products" count={all.length} lastUpdated={lastUpdated} />

      <ProductCatalog />
    </div>
  );
}
