"use client";

/**
 * /shop — THE PANTRY shelf (CHANGE 2 item 2).
 * Published products only, vertical filter chips on ?vertical= (same
 * URL-as-state contract as /recipes and /log). Display-only commerce:
 * no cart, no checkout. CollectionPage + ItemList JSON-LD.
 */

import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useLanguage } from "@/context/language-context";
import { UI, getProducts, getVerticals, type Product } from "@/data";
import { getVerticalColor } from "@/lib/vertical-colors";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { FilterChip } from "@/components/retro/filter-chip";
import { ProductCard } from "@/components/retro/product-card";
import { usePageMeta } from "@/hooks/use-page-meta";

export function ShopScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const [searchParams, setSearchParams] = useSearchParams();
  const verticalParam = searchParams.get("vertical") ?? "";

  const all = getProducts();
  const products: Product[] = verticalParam
    ? all.filter((p) => p.vertical === verticalParam)
    : all;

  usePageMeta({
    titleFa: ui.title_fa,
    titleEn: ui.title_en,
    descriptionFa: ui.sub_fa,
    descriptionEn: ui.sub_en,
  });

  /* -------- client-side CollectionPage + ItemList JSON-LD -------- */
  useEffect(() => {
    const items = products.map(
      (p) => `https://byte.food/#/shop?vertical=${p.vertical ?? ""}#${p.slug}`,
    );
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: isFa ? ui.title_fa : ui.title_en,
      inLanguage: isFa ? "fa" : "en",
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: products.length,
        itemListElement: products.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "Product",
            name: isFa ? p.name_fa : p.name_en,
            description: isFa ? p.blurb_fa : p.blurb_en,
            url: `https://byte.food/#/shop#${p.slug}`,
          },
        })),
      },
    });
    document.head.appendChild(script);
    return () => {
      document.head.removeChild(script);
    };
  }, [verticalParam, isFa]);

  function pickWorld(next: string) {
    const params = new URLSearchParams(searchParams);
    if (!next) params.delete("vertical");
    else params.set("vertical", next);
    setSearchParams(params);
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* ---------------- header + filter console ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {ui.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t(ui, "title")}</h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{t(ui, "sub")}</p>

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-2 border-ink bg-surface px-4 py-3 shadow-hard-sm">
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
              {t(ui, "filter_world")}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <FilterChip active={verticalParam === ""} onClick={() => pickWorld("")}>
                {t(ui, "filter_all")}
              </FilterChip>
              {getVerticals().map((v) => {
                const c = getVerticalColor(v.color);
                return (
                  <FilterChip
                    key={v.id}
                    active={verticalParam === v.id}
                    onClick={() => pickWorld(verticalParam === v.id ? "" : v.id)}
                    activeClass={`${c.bg} ${c.text}`}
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

      {/* ---------------- shelf ---------------- */}
      <section aria-label={t(ui, "title")} className="bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          {products.length === 0 ? (
            <div className="flex flex-col items-center border-2 border-dashed border-line py-16 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[40ch] font-display text-xl font-bold">
                {isFa ? ui.empty_fa : ui.empty_en}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_EMPTY_SHELF</p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {products.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          )}

          {/* shelf footnote — mono honesty rail */}
          <p className="mt-8 border-t-2 border-ink pt-3 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            {t(ui, "results")}: {String(all.length).padStart(2, "0")} · BYTE.PANTRY v1 · DISPLAY-ONLY
          </p>
        </div>
      </section>
    </div>
  );
}
