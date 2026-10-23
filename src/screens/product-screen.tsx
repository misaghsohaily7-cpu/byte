"use client";

/**
 * /shop/:slug — PANTRY ITEM detail page (R5a item 2).
 * Gallery (cover + imagesJson) · fa/en price (monospace) · blurb ·
 * «چرا این را انتخاب کردیم؟» · honest in-stock chip · SKU ·
 * CTA «سفارش این محصول» → /contact?product=… (honest: no fake checkout) ·
 * «دستورهای مرتبط» + «محصولات مرتبط».
 * Page-level metadata + Product/Breadcrumb JSON-LD render server-side in
 * src/app/(site)/shop/[slug]/page.tsx — this screen stays the interactive
 * bilingual half (language toggle, gallery state).
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Package, ShoppingBag } from "lucide-react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { ImageFrame } from "@/components/retro/image-frame";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { TagChip } from "@/components/retro/tag-chip";
import { AddToCart } from "@/components/retro/add-to-cart";
import { pixelBurst } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** one mono row of the order box (same chrome as the recipe SPEC.SYS rail) */
function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-cream/15 py-1.5 last:border-b-0">
      <span className="font-mono text-[10px] uppercase tracking-widest text-cream/60">{label}</span>
      <span dir="ltr" className="font-mono text-xs font-bold text-cream">
        {value}
      </span>
    </div>
  );
}

export function ProductScreen({ slug }: { slug: string }) {
  const { getProductBySlug, getProductRelatedRecipes, getRelatedProducts, getVertical } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.product as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const [activeImage, setActiveImage] = useState(0);
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* gallery index resets per product — render-time adjustment (AuthScreen
     precedent; an effect-setState would trip the cascading-render rule) */
  const [prevSlug, setPrevSlug] = useState(slug);
  if (prevSlug !== slug) {
    setPrevSlug(slug);
    setActiveImage(0);
  }

  const product = getProductBySlug(slug);

  /* gallery = cover first, then the imagesJson gallery — deduped, ordered */
  const gallery = useMemo(() => {
    if (!product) return [] as string[];
    const list = [product.image, ...(product.images ?? [])].filter(
      (src): src is string => Boolean(src && src.trim()),
    );
    return [...new Set(list)];
  }, [product]);

  /* live tab title — flips with the language toggle (server metadata stays FA) */
  useEffect(() => {
    const p = getProductBySlug(slug);
    setLiveTabTitle(p ? { fa: p.name_fa, en: p.name_en } : null);
    return () => setLiveTabTitle(null);
  }, [slug, getProductBySlug]);

  /* ---------------- not found: CRUMB state ---------------- */
  /* The server route already 404s unknown/unpublished slugs; this guard
     covers a stale ISR bake reaching a client before revalidation. */
  if (!product || !product.published) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{t(ui, "not_found")}</h1>
        <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">{ui.err_code}</p>
        <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
          <Link href="/shop">{t(ui, "back_all")}</Link>
        </RetroButton>
      </div>
    );
  }

  const vertical = product.vertical ? getVertical(product.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const name = isFa ? product.name_fa : product.name_en;
  const blurb = isFa ? product.blurb_fa : product.blurb_en;
  const priceMain = (isFa ? product.price_fa : product.price_en) ?? "—";
  const priceAlt = isFa ? product.price_en : product.price_fa;
  const why = (isFa ? product.why_chose_fa : product.why_chose_en) ?? null;
  const whyParagraphs = (why ?? "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const relatedRecipes = getProductRelatedRecipes(product);
  const relatedProducts = getRelatedProducts(product);
  const activeSrc = gallery[Math.min(activeImage, gallery.length - 1)];

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs
        items={[
          { label: isFa ? shopUi.title_fa : shopUi.title_en, to: "/shop" },
          { label: name },
        ]}
      />

      {/* ---------------- hero: info + gallery ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto grid w-full max-w-6xl items-start gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 md:py-14">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.kicker}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
                  color.chip,
                )}
              >
                <span aria-hidden className="inline-block h-2 w-2 border border-ink bg-current opacity-40" />
                {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : product.vertical}
              </span>
              <span
                aria-label={t(ui, "stock_aria")}
                className={cn(
                  "inline-flex items-center gap-1.5 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
                  product.in_stock ? "bg-leaf-deep text-surface" : "bg-brand-deep text-surface",
                )}
              >
                <span aria-hidden className="inline-block h-2 w-2 bg-current" />
                {product.in_stock ? t(ui, "stock_in") : t(ui, "stock_out")}
              </span>
              {product.sku && (
                <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                  {ui.sku_label}: {product.sku}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl">
              {name}
            </h1>
            <p className="mt-4 max-w-[60ch] text-start leading-7 text-ink-soft">{blurb}</p>

            {/* tag chips → /tags/:slug aggregate pages */}
            {product.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {product.tags.map((tag) => (
                  <TagChip key={tag} slug={tag} />
                ))}
              </div>
            )}

            <p dir="ltr" className="mt-6 font-mono text-[11px] uppercase tracking-widest text-ink-soft/70">
              {product.sku ? `SKU.${product.sku.toUpperCase()}` : `${product.slug.toUpperCase()}.PANTRY`} ·{" "}
              {product.in_stock ? "ON.SHELF" : "RESTOCK.PENDING"}
            </p>
          </div>

          {/* gallery */}
          <div aria-label={t(ui, "gallery_aria")}>
            {gallery.length > 0 && activeSrc ? (
              <>
                <ImageFrame
                  src={activeSrc}
                  alt={name}
                  label={`${product.slug.toUpperCase()}.${String(activeImage + 1).padStart(2, "0")}`}
                  aspect="aspect-[4/3]"
                  className="shadow-hard-lg hover-lift-lg"
                />
                {gallery.length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t(ui, "gallery_aria")}>
                    {gallery.map((src, i) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setActiveImage(i)}
                        aria-pressed={i === activeImage}
                        aria-label={`${t(ui, "thumb_aria")} ${i + 1}`}
                        className={cn(
                          "relative h-14 w-16 border-2 border-ink bg-surface-dim transition-colors",
                          i === activeImage ? "outline outline-2 outline-offset-2 outline-brand" : "hover:bg-surface",
                        )}
                      >
                        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                        <span className="absolute bottom-0 end-0 bg-ink px-1 font-mono text-[8px] font-bold text-cream">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              /* typographic fallback — the seed catalog carries no photos;
                 the ink panel keeps the shelf's visual weight honest */
              <div className="flex aspect-[4/3] flex-col items-center justify-center border-2 border-ink bg-ink p-[var(--sp-6)] text-center shadow-hard-lg">
                <Package className="h-10 w-10 text-mustard" aria-hidden />
                <p dir="ltr" className="mt-4 break-all font-pixel text-[10px] leading-relaxed text-cream">
                  {product.slug.toUpperCase()}
                </p>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-cream/60">
                  {isFa ? ui.no_image_fa : ui.no_image_en}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ---------------- why-chose + order box ---------------- */}
      <section className="border-b-2 border-ink bg-surface">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-[1fr_360px]">
          {/* why we chose it */}
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.why_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{t(ui, "why_title")}</h2>
            {whyParagraphs.length > 0 ? (
              <div className="mt-6 max-w-[70ch] space-y-5">
                {whyParagraphs.map((paragraph, i) => (
                  <p
                    key={i}
                    className={cn(
                      "leading-8 text-ink-soft",
                      i === 0 && "text-lg font-medium leading-9 text-ink",
                    )}
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : (
              <p className="mt-6 max-w-[70ch] border-2 border-dashed border-line px-4 py-3 font-mono text-[11px] uppercase tracking-widest text-ink-soft">
                {isFa ? "یادداشت سردبیری ثبت نشده است." : "NO EDITORIAL NOTE YET."}
              </p>
            )}
          </div>

          {/* order box — PRICE / STOCK / SKU / CTA */}
          <aside className="h-fit lg:sticky lg:top-24">
            <div className="border-2 border-ink bg-ink p-5 text-cream shadow-hard-lg">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-mustard">
                ORDER.SYS
              </p>
              <div className="mt-4">
                <p className="font-mono text-[10px] uppercase tracking-widest text-cream/60">
                  {t(ui, "price_label")}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-mustard">{priceMain}</p>
                {priceAlt && (
                  <p dir="ltr" className="mt-1 font-mono text-[11px] tracking-wider text-cream/60">
                    {isFa ? "EN" : "FA"}: {priceAlt}
                  </p>
                )}
              </div>
              <div className="mt-4 space-y-0 border-t border-cream/15 pt-3">
                <SpecRow
                  label={t(ui, "stock_aria")}
                  value={product.in_stock ? t(ui, "stock_in") : t(ui, "stock_out")}
                />
                <SpecRow label={t(ui, "sku_label")} value={product.sku ?? "—"} />
              </div>
              {/* P1 — cart add ⇄ stepper (inquire CTA below stays) */}
              <AddToCart product={product} className="mt-5 w-full" />
              <RetroButton asChild tone="primary" className="mt-3 w-full font-mono text-xs">
                <Link
                  href={`/contact?product=${encodeURIComponent(product.slug)}`}
                  onClick={(event) => void pixelBurst(event.currentTarget)}
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden />
                  {t(ui, "order_cta")}
                </Link>
              </RetroButton>
              <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-cream/50">
                {t(ui, "order_note")}
              </p>
            </div>
          </aside>
        </div>
      </section>

      {/* ---------------- related recipes ---------------- */}
      {relatedRecipes.length > 0 && (
        <section aria-label={t(ui, "related_recipes")} className="border-b-2 border-ink bg-surface-dim">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.related_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "related_recipes")}
            </h2>
            <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">
              {isFa
                ? `این محصول برای پخت این دستورها انتخاب شده است — ${product.related_recipe_ids.length} پیوند مستقیم.`
                : `Picked for baking these — ${product.related_recipe_ids.length} direct link(s).`}
            </p>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {relatedRecipes.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- related products ---------------- */}
      {relatedProducts.length > 0 && (
        <section aria-label={t(ui, "related_products")} className="bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.related_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "related_products")}
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {relatedProducts.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* shelf footnote — keeps the mono honesty rail of the listing */}
      <section className="border-t-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6">
          <RetroButton asChild tone="ghost" className="font-mono text-[11px]">
            <Link href="/shop">
              {t(ui, "back_all")}
              <Arrow className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </RetroButton>
        </div>
      </section>
    </div>
  );
}
