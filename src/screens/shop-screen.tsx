"use client";

/**
 * /shop — THE PANTRY shelf (CHANGE 2 item 2).
 * Published products only, vertical filter chips on ?vertical= (same
 * URL-as-state contract as /recipes and /log). Cart (P1) is a guest
 * localStorage shelf — still NO checkout: ordering is Phase 3B.
 * The CollectionPage + ItemList JSON-LD is rendered server-side by
 * src/app/shop/page.tsx with REAL de-hashed URLs (R2 Batch C).
 */

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { FilterChip } from "@/components/retro/filter-chip";
import { ProductCard } from "@/components/retro/product-card";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { latestContentUpdate } from "@/lib/catalog-last-updated";

export function ShopScreen() {
  const { getProducts, getVerticals } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const verticalParam = searchParams.get("vertical") ?? "";

  const all = getProducts();
  const lastUpdated = latestContentUpdate(all.map((product) => product.updated_at));
  const products: Product[] = verticalParam
    ? all.filter((p) => p.vertical === verticalParam)
    : all;
  const pagination = useCatalogPagination(products);

  function pickWorld(next: string) {
    const params = new URLSearchParams(searchParams);
    params.delete("page");
    if (!next) params.delete("vertical");
    else params.set("vertical", next);
    const qs = params.toString();
    router.push(`${qs ? `${pathname}?${qs}` : pathname}#catalog-results`);
  }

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

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 surface-raised-sm px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
              {t(ui, "filter_world")}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <FilterChip active={verticalParam === ""} onClick={() => pickWorld("")}>
                {t(ui, "filter_all")}
              </FilterChip>
              {getVerticals().map((v) => {
                return (
                  <FilterChip
                    key={v.id}
                    active={verticalParam === v.id}
                    onClick={() => pickWorld(verticalParam === v.id ? "" : v.id)}


                  >
                    {isFa ? v.name_fa : v.name_en}
                  </FilterChip>
                );
              })}
            </div>
            <p dir="ltr" className="ms-auto font-mono text-[11px] font-bold tracking-wider text-ink">
              {String(products.length).padStart(2, "0")} {t(ui, "results")}
            </p>
          </div>
        </div>
      </section>

      <CatalogStatusStrip kind="products" count={all.length} lastUpdated={lastUpdated} />

      {/* ---------------- shelf ---------------- */}
      <section id="catalog-results" aria-label={t(ui, "title")} data-reveal className="scroll-mt-24 bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-10 sm:px-6 md:py-14">
          <CatalogPagination pagination={pagination} />
          {products.length === 0 ? (
            <div className="flex flex-col items-center border-2 border-dashed border-line py-16 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[40ch] font-display text-xl font-bold">
                {isFa ? ui.empty_fa : ui.empty_en}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_EMPTY_SHELF</p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {pagination.items.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          )}

          <CatalogPagination pagination={pagination} showPageSize={false} />
          {/* shelf footnote — mono honesty rail */}
          <p className="mt-8 border-t-2 border-ink pt-3 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            {t(ui, "results")}: {String(all.length).padStart(2, "0")} · BYTE.PANTRY v1 · DISPLAY-ONLY
          </p>
        </div>
      </section>
    </div>
  );
}
