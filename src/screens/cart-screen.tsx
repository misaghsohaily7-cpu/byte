"use client";

/**
 * P1 — /cart. Guest cart lines from `byte-cart-v1`, resolved against the
 * live catalog: slugs that are no longer published are PRUNED on resolve
 * (dropped from storage, never rendered). Line = thumb + bilingual name +
 * editorial unit price + stepper (− qty +, shared AddToCart control) +
 * remove + exact BigInt line total. Subtotal via cart-math in Rial. CHECKOUT is deliberately DISABLED — ordering is
 * Phase 3B, the card says so honestly. Empty → the shelf doorway.
 */

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { ArrowLeft, ArrowRight, Package, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { formatIranianRials, parsePriceRials, totalFor } from "@/lib/cart-math";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { AddToCart } from "@/components/retro/add-to-cart";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export function CartScreen() {
  const { getProducts } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.cart as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const { items, prune, remove, clear } = useCart();
  const { toast } = useToast();
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  const bySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of getProducts()) map.set(p.slug, p);
    return map;
  }, [getProducts]);

  /* resolve = drop unpublished/unknown slugs from storage once the catalog is known */
  useEffect(() => {
    if (items.length === 0) return;
    const valid = new Set(items.map((i) => i.slug).filter((s) => bySlug.has(s)));
    prune(valid);
  }, [bySlug]);

  const lines = items
    .map((item) => {
      const product = bySlug.get(item.slug);
      if (!product) return null; // unpublished → invisible (and pruned above)
      const preferredPrice = isFa ? product.price_fa : product.price_en;
      const fallbackPrice = isFa ? product.price_en : product.price_fa;
      const hasPreferredPrice = Boolean(preferredPrice?.trim());
      const priceText = hasPreferredPrice ? preferredPrice! : fallbackPrice?.trim() ? fallbackPrice : "—";
      const priceIsFa = hasPreferredPrice ? isFa : !isFa;
      const unit = parsePriceRials(priceText, priceIsFa);
      return { item, product, unit, priceText };
    })
    .filter((l): l is { item: (typeof items)[number]; product: Product; unit: bigint | null; priceText: string } =>
      Boolean(l),
    );

  const subtotal = totalFor(lines.map((l) => ({ unitPrice: l.unit, qty: l.item.qty })));
  const hasUnpriced = lines.some((l) => l.unit === null);

  return (
    <div className="flex flex-1 flex-col">
      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <PixelCrumb />
          <p className="mt-4 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {t(ui, "title_fa")}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{t(ui, "sub_fa")}</p>
          {lines.length > 0 && (
            <p dir="ltr" className="mt-3 inline-block surface-raised-sm px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest">
              {lines.reduce((s, l) => s + l.item.qty, 0)} {isFa ? ui.items_count_fa : ui.items_count_en}
            </p>
          )}
        </div>
      </section>

      {/* ---------------- body ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[1fr_320px] md:py-14">
          {/* lines */}
          <div className="min-w-0 space-y-3">
            {lines.length === 0 ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center border-2 border-dashed border-line bg-cream p-8 text-center">
                <ShoppingBag className="h-8 w-8 text-ink-soft" aria-hidden />
                <p className="mt-3 font-pixel text-[10px] leading-relaxed text-ink-soft">{ui.err_code}</p>
                <p className="mt-3 max-w-[42ch] text-sm leading-6 text-ink-soft">
                  {isFa ? ui.empty_fa : ui.empty_en}
                </p>
                <Link
                  href="/shop"
                  className="mt-5 inline-flex min-h-12 items-center gap-2 border-2 border-ink bg-mustard px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-ink-on-accent pressable-sm hover:bg-mustard/90"
                >
                  {isFa ? ui.browse_fa : ui.browse_en}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            ) : (
              lines.map(({ item, product, unit, priceText }) => {
                return (
                  <article
                    key={item.slug}
                    dir="auto"
                    className="flex flex-wrap items-center gap-3 surface-raised-sm p-3 sm:gap-4 sm:p-4"
                  >
                    {/* thumb — image or mono SKU block */}
                    <Link
                      href={`/shop/${product.slug}`}
                      aria-label={isFa ? product.name_fa : product.name_en}
                      className="h-16 w-16 shrink-0 overflow-hidden border-2 border-ink bg-cream"
                    >
                      {product.image ? (
                        <img src={product.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          <Package className="h-6 w-6 text-ink-soft" aria-hidden />
                        </span>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/shop/${product.slug}`}
                        className="block truncate font-display text-base font-bold hover:underline"
                      >
                        {isFa ? product.name_fa : product.name_en}
                      </Link>
                      {(isFa ? product.name_en : product.name_fa) && (
                        <p className="truncate font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                          {isFa ? product.name_en : product.name_fa}
                        </p>
                      )}
                      <p dir="ltr" className="mt-1 font-mono text-[11px] tracking-wider text-ink-soft">
                        {isFa ? ui.unit_fa : ui.unit_en}: {priceText}
                        {unit === null && (
                          <span className="ms-2 text-brand-deep">·</span>
                        )}
                      </p>
                    </div>

                    {/* stepper (shared control) */}
                    <AddToCart product={product} showCartLink={false} />

                    <div className="text-end">
                      <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                        {t(ui, "line_total_fa")}
                      </p>
                      <p dir="ltr" className={cn("font-mono text-sm font-bold", !unit && "text-ink-soft")}>
                        {unit === null ? "—" : formatIranianRials(unit * BigInt(item.qty), isFa)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        remove(item.slug);
                        toast({ description: isFa ? ui.removed_fa : ui.removed_en });
                      }}
                      aria-label={`${isFa ? ui.remove_aria_fa : ui.remove_aria_en}: ${isFa ? product.name_fa : product.name_en}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-ink bg-cream text-brand-deep pressable-sm hover:bg-brand-deep hover:text-cream"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </article>
                );
              })
            )}

            {lines.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clear();
                  toast({ description: isFa ? ui.cleared_fa : ui.cleared_en });
                }}
                className="inline-flex min-h-10 items-center gap-1.5 surface-raised-sm px-3 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-surface-dim"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                {isFa ? ui.clear_fa : ui.clear_en}
              </button>
            )}
          </div>

          {/* summary rail */}
          <aside className="h-fit md:sticky md:top-24">
            <div className="border-2 border-ink bg-ink p-5 text-cream shadow-hard-lg">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-mustard">
                TOTAL.SYS
              </p>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-cream/60">
                {t(ui, "subtotal_fa")}
              </p>
              <p dir="ltr" className="mt-1 font-mono text-2xl font-bold text-mustard">
                {lines.length === 0 || hasUnpriced ? "—" : formatIranianRials(subtotal, isFa)}
              </p>
              {hasUnpriced && (
                <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-cream/50">
                  {isFa
                    ? "بعضی قیمت‌ها عددی نیستند — روی «—» دیده می‌شوند."
                    : "SOME LINES CARRY NON-NUMERIC PRICES — SHOWN AS «—»."}
                </p>
              )}

              {/* 3B gate — honest, disabled, no fake flow */}
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="mt-5 flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 border-2 border-cream/40 bg-cream/10 px-4 font-mono text-xs font-bold uppercase tracking-widest text-cream/50"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden />
                {isFa ? ui.checkout_fa : ui.checkout_en}
              </button>
              <p className="mt-2 text-center font-mono text-[9px] uppercase tracking-widest text-mustard">
                {isFa ? ui.checkout_note_fa : ui.checkout_note_en}
              </p>

              <Link
                href="/shop"
                className="mt-5 flex min-h-11 items-center justify-center gap-2 border-2 border-ink bg-cream px-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink hover:bg-surface-dim"
              >
                <Arrow className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
                {isFa ? ui.back_shop_fa : ui.back_shop_en}
              </Link>
            </div>
            <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-ink-soft">
              {t(shopUi, "kicker")} · {isFa ? "حداکثر ۹۹ از هر قلم" : "MAX 99 PER ITEM"}
            </p>
          </aside>
        </div>
      </section>
    </div>
  );
}
