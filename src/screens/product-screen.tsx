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
import { ArrowLeft, ArrowRight, BadgeCheck, Package, ShoppingBag, Store, Truck } from "lucide-react";
import { formatToman } from "@/lib/cart-math";
import { SHOP_SHIPPING_METHODS } from "@/lib/shop-shipping";
import { isPurchasableProduct } from "@/lib/shop-recommendations";
import { toPersianDigits } from "@/lib/design/numbers";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useOptionalCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { useToast } from "@/hooks/use-toast";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Surface } from "@/components/ui/surface";
import { ImageFrame } from "@/components/retro/image-frame";
import { ProductCard } from "@/components/retro/product-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RelatedToolsSection } from "@/components/retro/related-tools-section";
import { TagChip } from "@/components/retro/tag-chip";
import { AddToCart } from "@/components/retro/add-to-cart";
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
  const cart = useOptionalCart();
  const { toast } = useToast();
  const ui = UI.product as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const [activeImage, setActiveImage] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* gallery index resets per product — render-time adjustment (AuthScreen
     precedent; an effect-setState would trip the cascading-render rule) */
  const [prevSlug, setPrevSlug] = useState(slug);
  if (prevSlug !== slug) {
    setPrevSlug(slug);
    setActiveImage(0);
    setSelectedVariantId(null);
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
        <Button asChild className="mt-8 text-xs">
          <Link href="/shop">{t(ui, "back_all")}</Link>
        </Button>
      </div>
    );
  }

  const vertical = product.vertical ? getVertical(product.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const name = isFa ? product.name_fa : product.name_en;
  const blurb = isFa ? product.blurb_fa : product.blurb_en;
  const variants = product.variants ?? [];
  const selectedVariant =
    variants.length > 0
      ? (variants.find((v) => v.id === selectedVariantId) ??
        variants.find((v) => v.in_stock) ??
        variants[0])
      : null;
  const effectiveInStock = selectedVariant ? selectedVariant.in_stock : product.in_stock;
  const effectiveSku = selectedVariant?.sku || product.sku;
  const priceMain =
    (selectedVariant
      ? (isFa ? selectedVariant.price_fa : selectedVariant.price_en)
      : (isFa ? product.price_fa : product.price_en)) ??
    (isFa ? "قیمت نیازمند بررسی" : "Price needs review");
  const priceAlt = selectedVariant
    ? (isFa ? selectedVariant.price_en : selectedVariant.price_fa)
    : (isFa ? product.price_en : product.price_fa);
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
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto grid w-full max-w-6xl items-start gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 md:py-14">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.kicker}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge className={cn("gap-1.5", color.chip)}>
                <span aria-hidden className="inline-block h-2 w-2 rounded-base border border-border bg-current opacity-40" />
                {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : product.vertical}
              </Badge>
              <Badge
                aria-label={t(ui, "stock_aria")}
                variant={product.in_stock ? "solidLeaf" : "solidBrand"}
                className="gap-1.5"
              >
                <span aria-hidden className="inline-block h-2 w-2 bg-current" />
                {product.in_stock ? t(ui, "stock_in") : t(ui, "stock_out")}
              </Badge>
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

            <div className="mt-5">
              {product.partner ? (
                <Link
                  href={`/partners/${product.partner.slug}`}
                  className="inline-flex flex-wrap items-center gap-2 rounded-base border-2 border-brand/50 bg-brand/10 px-3.5 py-2 text-xs font-bold text-brand-deep transition-colors hover:bg-brand/20"
                >
                  <Store className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{isFa ? "فروشنده رسمی همکار:" : "Partner seller:"}</span>
                  <span className="font-display text-sm text-ink">{product.partner.name}</span>
                  <BadgeCheck className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
                  <span className="ms-1 inline-flex items-center gap-1 text-[11px] underline-offset-2 hover:underline">
                    {isFa ? "مشاهده فروشگاه" : "View store"}
                    <Arrow className="h-3 w-3" aria-hidden />
                  </span>
                </Link>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-base border-2 border-border/30 bg-surface px-3.5 py-2 font-body text-xs font-semibold text-ink-soft">
                  <Store className="h-4 w-4 shrink-0 text-leaf-deep" aria-hidden />
                  {isFa ? "عرضه رسمی فروشگاه بایت" : "Official BYTE Store"}
                </span>
              )}
            </div>

            <p
              dir={isFa ? "rtl" : "ltr"}
              className={cn(
                "mt-6 text-ink-soft/75",
                isFa ? "font-body text-xs font-medium" : "font-mono text-[11px] uppercase tracking-widest",
              )}
            >
              {product.sku ? `${t(ui, "sku_label")}: ${product.sku.toUpperCase()}` : name} ·{" "}
              {product.in_stock ? t(ui, "stock_in") : t(ui, "stock_out")}
            </p>
          </div>

          {/* gallery */}
          <div aria-label={t(ui, "gallery_aria")}>
            {gallery.length > 0 && activeSrc ? (
              <>
                <ImageFrame
                  src={activeSrc}
                  alt={name}
                  aspect="aspect-[4/3]"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  priority={activeImage === 0}
                  className="shadow-hard-lg hover-lift-lg"
                />
                {gallery.length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t(ui, "gallery_aria")}>
                    {gallery.map((src, i) => (
                      <Button
                        key={src}
                        type="button"
                        variant={i === activeImage ? "mustard" : "outline"}
                        size="icon"
                        onClick={() => setActiveImage(i)}
                        aria-pressed={i === activeImage}
                        aria-label={`${t(ui, "thumb_aria")} ${i + 1}`}
                        className={cn(
                          "relative h-14 w-16 overflow-hidden bg-surface-dim p-0",
                          i === activeImage && "ring-2 ring-brand ring-offset-2",
                        )}
                      >
                        <img src={src} alt="" width={64} height={56} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        <span className="absolute bottom-0 end-0 bg-ink px-1 font-mono text-[8px] font-bold text-cream">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              /* typographic fallback — the seed catalog carries no photos;
                 the ink panel keeps the shelf's visual weight honest */
              <Card className="aspect-[4/3] items-center justify-center gap-0 bg-ink p-[var(--sp-6)] text-center shadow-hard-lg">
                <Package className="h-10 w-10 text-mustard" aria-hidden />
                <p dir="ltr" className="mt-4 break-all font-pixel text-[10px] leading-relaxed text-cream">
                  {product.slug.toUpperCase()}
                </p>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-cream/60">
                  {isFa ? ui.no_image_fa : ui.no_image_en}
                </p>
              </Card>
            )}
          </div>
        </div>
      </section>

      {/* ---------------- why-chose + order box ---------------- */}
      <PageSection tone="surface" containerClassName="grid gap-8 lg:grid-cols-[1fr_360px]">
          {/* why we chose it */}
          <div className="min-w-0">
            <SectionHeader kicker={ui.why_kicker} title={t(ui, "why_title")} className="mb-0" />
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
              <Surface variant="dashed" className="mt-6 max-w-[70ch] px-4 py-3 font-body text-sm text-ink-soft">
                {isFa ? "توضیحی ثبت نشده است." : "No editorial note yet."}
              </Surface>
            )}
          </div>

          {/* order box — PRICE / STOCK / SKU / CTA */}
          <aside className="h-fit lg:sticky lg:top-[calc(var(--site-header-h)+1rem)]">
            <Card className="gap-0 bg-ink p-5 text-cream shadow-hard-lg">
              <p className={cn("font-bold text-mustard", isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-[0.3em]")}>
                {isFa ? "سفارش محصول" : "PRODUCT ORDER"}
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
                  label={isFa ? "فروشنده" : "SELLER"}
                  value={product.partner?.name ?? (isFa ? "فروشگاه بایت" : "BYTE Store")}
                />
                <SpecRow
                  label={t(ui, "stock_aria")}
                  value={effectiveInStock ? t(ui, "stock_in") : t(ui, "stock_out")}
                />
                <SpecRow label={t(ui, "sku_label")} value={effectiveSku ?? "—"} />
              </div>

              {variants.length > 0 && (
                <div className="mt-4 border-t border-cream/15 pt-3">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-mustard">
                    {isFa ? "انتخاب مدل / وزن" : "SELECT VARIANT"}
                  </p>
                  <div
                    role="radiogroup"
                    aria-label={isFa ? "انتخاب مدل محصول" : "Select product variant"}
                    className="mt-2 grid gap-2"
                  >
                    {variants.map((variant) => {
                      const active = selectedVariant?.id === variant.id;
                      const variantPrice = isFa ? variant.price_fa : variant.price_en;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSelectedVariantId(variant.id)}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-base border px-3 py-2 text-start text-xs transition-colors",
                            active
                              ? "border-mustard bg-mustard/20 text-cream"
                              : "border-cream/25 bg-cream/5 text-cream/80 hover:border-cream/50",
                            !variant.in_stock && "opacity-60",
                          )}
                        >
                          <span className="font-body font-bold">
                            {isFa ? variant.name_fa : variant.name_en}
                            {!variant.in_stock && (
                              <span className="ms-1.5 text-[10px] font-normal text-cream/60">
                                ({isFa ? "ناموجود" : "Out of stock"})
                              </span>
                            )}
                          </span>
                          {variantPrice && (
                            <span dir="ltr" className="shrink-0 font-mono text-[11px] font-bold text-mustard">
                              {variantPrice}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-4 rounded-base border border-cream/20 bg-cream/5 px-3 py-2.5 text-xs text-cream/85">
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-mustard">
                  <Truck className="h-3.5 w-3.5" aria-hidden />
                  {t(ui, "shipping_kicker")}
                </p>
                <p className="mt-1.5 leading-5">
                  {isFa ? SHOP_SHIPPING_METHODS.pishtaz.nameFa : SHOP_SHIPPING_METHODS.pishtaz.nameEn}:{" "}
                  <span dir="ltr" className="font-mono font-bold text-cream">
                    {formatToman(SHOP_SHIPPING_METHODS.pishtaz.defaultFeeToman, isFa)}
                  </span>
                  {SHOP_SHIPPING_METHODS.pishtaz.freeOverToman && (
                    <>
                      {" · "}
                      <span>
                        {t(ui, "shipping_pishtaz_free")}{" "}
                        <bdi dir="ltr" className="font-mono font-bold text-mustard">
                          {formatToman(SHOP_SHIPPING_METHODS.pishtaz.freeOverToman, isFa)}
                        </bdi>
                      </span>
                    </>
                  )}
                </p>
                <p className="mt-1 text-cream/70">{t(ui, "shipping_tipax_note")}</p>
              </div>

              {/* P1 — cart add ⇄ stepper (inquire CTA below stays) */}
              <AddToCart product={product} variant={selectedVariant} className="mt-5 w-full" />
              <Button
                asChild
                variant="outline"
                className="mt-3 w-full border-cream/30 bg-transparent text-xs text-cream shadow-none hover:bg-cream hover:text-ink"
              >
                <Link
                  href={`/contact?product=${encodeURIComponent(product.slug)}`}
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden />
                  {t(ui, "order_cta")}
                </Link>
              </Button>
              <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-cream/50">
                {t(ui, "order_note")}
              </p>
            </Card>
          </aside>
      </PageSection>

      {/* ---------------- related tools ---------------- */}
      <RelatedToolsSection toolSlugs={product.related_tool_ids} surface="cream" />

      {/* ---------------- related recipes ---------------- */}
      {relatedRecipes.length > 0 && (
        <PageSection tone="dim" ariaLabel={t(ui, "related_recipes")}>
          <SectionHeader
            kicker={ui.related_kicker}
            title={t(ui, "related_recipes")}
            description={
              isFa
                ? `این محصول برای پخت این دستورها انتخاب شده است — ${product.related_recipe_ids.length} پیوند مستقیم.`
                : `Picked for baking these — ${product.related_recipe_ids.length} direct link(s).`
            }
          />
          <div className="grid gap-6 md:grid-cols-3">
            {relatedRecipes.map((recipe) => (
              <RecipeCard key={recipe.slug} recipe={recipe} />
            ))}
          </div>
        </PageSection>
      )}

      {/* ---------------- related products ---------------- */}
      {relatedProducts.length > 0 && (() => {
        const companionProducts = relatedProducts.filter(isPurchasableProduct).slice(0, 2);
        const bundleProducts =
          isPurchasableProduct(product) && companionProducts.length > 0
            ? [product, ...companionProducts]
            : [];
        const addBundle = () => {
          if (!cart || bundleProducts.length === 0) return;
          for (const item of bundleProducts) {
            cart.add(item.slug, 1, item.price_toman!);
          }
          toast({
            title: isFa ? "بسته پیشنهادی به سبد خرید اضافه شد" : "Product bundle added to cart",
            description: isFa
              ? `${toPersianDigits(String(bundleProducts.length))} محصول با هم به سبد شما افزوده شد.`
              : `Added ${bundleProducts.length} bundled products to your cart.`,
          });
        };
        return (
          <PageSection tone="cream" border="none" ariaLabel={t(ui, "related_products")}>
            <SectionHeader kicker={ui.related_kicker} title={t(ui, "related_products")} />
            {bundleProducts.length >= 2 && (
              <Surface variant="flat" className="mb-6 flex flex-wrap items-center justify-between gap-4 bg-surface p-4 sm:p-5">
                <div className="min-w-0 space-y-1">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">
                    BYTE · COMPANION BUNDLE
                  </p>
                  <p className="font-display text-base font-bold sm:text-lg">
                    {isFa ? "خرید یکجا با مکمل‌های پیشنهادی" : "Buy together with companions"}
                  </p>
                  <p className="text-xs leading-6 text-ink-soft">
                    {bundleProducts.map((item) => (isFa ? item.name_fa : item.name_en)).join(" + ")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="mustard"
                  size="sm"
                  disabled={!cart}
                  onClick={addBundle}
                  className="shrink-0 gap-2 font-body text-xs font-bold"
                >
                  <ShoppingBag className="size-4" aria-hidden />
                  {isFa ? "افزودن کل بسته به سبد خرید" : "Add bundle to cart"}
                </Button>
              </Surface>
            )}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {relatedProducts.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          </PageSection>
        );
      })()}

      {/* shelf footnote — keeps the mono honesty rail of the listing */}
      <section className="border-t-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6">
          <Button asChild variant="ghost" size="sm" className="text-[11px]">
            <Link href="/shop">
              {t(ui, "back_all")}
              <Arrow className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
