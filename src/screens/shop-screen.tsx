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
import { PageHero } from "@/components/layout/page-hero";
import { ProductCatalog } from "@/components/retro/product-catalog";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { latestContentUpdate } from "@/lib/catalog-last-updated";

export function ShopScreen() {
  const { getProducts } = useContent();
  const { t } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const all = getProducts();
  const lastUpdated = latestContentUpdate(all.map((product) => product.updated_at));

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "sub")}
        className="[&>div]:2xl:max-w-[1280px]"
      />

      <CatalogStatusStrip kind="products" count={all.length} lastUpdated={lastUpdated} />

      <ProductCatalog />
    </div>
  );
}
