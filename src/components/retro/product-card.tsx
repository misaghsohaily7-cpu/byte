"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Package } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { TagChip } from "@/components/retro/tag-chip";
import { AddToCart } from "@/components/retro/add-to-cart";
import { Surface } from "@/components/ui/surface";
import { VerticalPixelMark } from "@/components/brand/vertical-pixel-mark";
import { FavoriteButton } from "@/components/retro/favorite-button";

/**
 * PANTRY product card — links to /shop/:slug (R5a item 2: the detail page
 * now exists, so the shelf card is the doorway, not the destination).
 * Rail F5 — the typographic card gains a VERTICAL-TINTED placeholder
 * panel (the --vertical-muted/--vertical-text tokens): the shelf keeps
 * its honest no-photography design but reads as a retail grid.
 * Stock chip is HONEST — reads the in_stock flag instead of always
 * shouting IN STOCK.
 */
export function ProductCard({ product }: { product: Product }) {
  const { getVertical, getVerticalDisplayName } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const pUi = UI.product as Record<string, string>;
  const vertical = product.vertical ? getVertical(product.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const price = (isFa ? product.price_fa : product.price_en) ?? "";
  const inStock = product.in_stock;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <Surface
      {...color.data}
      variant="raised"
      interactive
      className="product-card group relative flex flex-col border-s-4 border-s-[var(--vertical-primary)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <Link href={`/shop/${product.slug}`} aria-label={isFa ? product.name_fa : product.name_en}>
        <div className="flex items-center justify-between gap-2 border-b-2 border-ink bg-ink px-3 py-2">
          <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-cream">
            {(product.sku ?? product.slug).toUpperCase()}.SKU
          </span>
          <VerticalPixelMark />
        </div>
        <div
          {...color.data}
          className="flex aspect-[16/10] items-center justify-center border-b-2 border-ink bg-[var(--vertical-muted)]"
        >
          <Package
            aria-hidden
            className="h-14 w-14 text-[var(--vertical-primary)] transition-transform group-hover:scale-110"
          />
          <span dir="rtl" className="ms-2 max-w-[16ch] font-mono text-[9px] uppercase tracking-widest text-[var(--vertical-text)] opacity-70">
            {(product.vertical && getVerticalDisplayName(product.vertical, isFa ? "fa" : "en")) || ""}
          </span>
        </div>
      </Link>
      <FavoriteButton slug={product.slug} type="product" className="top-12" />

      <div className="flex flex-1 flex-col p-4">
        <Link href={`/shop/${product.slug}`} className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
          <div className="flex items-center justify-between gap-2">
            <span
              {...color.data}
              className={`inline-flex items-center gap-1.5 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest ${color.chip}`}
            >
              <span aria-hidden className="inline-block h-2 w-2 border border-ink bg-current opacity-40" />
              {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : product.vertical}
            </span>
            <span className={cnStock(inStock)}>
              {inStock ? t(ui, "stock_in") : t(pUi, "stock_out")}
            </span>
          </div>

          <h3 className="mt-3 font-display text-lg font-bold leading-snug">
            {isFa ? product.name_fa : product.name_en}
          </h3>
          <p className="body-fa mt-2 flex-1 text-ink-soft">
            {isFa ? product.blurb_fa : product.blurb_en}
          </p>
        </Link>

        {product.tags.length > 0 && (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
            {product.tags.map((tag) => <TagChip key={tag} slug={tag} />)}
          </div>
        )}

        <Link href={`/shop/${product.slug}`} className="mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <div className="flex items-baseline justify-between gap-2 border-t-2 border-dashed border-line pt-3">
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
              {t(ui, "price_label")}
            </span>
            <p className="font-mono text-sm font-bold">{price}</p>
          </div>
          <span className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
            {isFa ? "مشاهده" : "VIEW"}
            <Arrow
              className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5 rtl:group-hover:-translate-x-0.5 rtl:group-hover:translate-y-0.5"
              aria-hidden
            />
          </span>
        </Link>

        {product.partner && (
          <span className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            {isFa ? "توسط " : "By "}
            <Link href={`/partners/${product.partner.slug}`} className="font-bold text-brand-deep underline-offset-2 hover:underline">
              {product.partner.name}
            </Link>
          </span>
        )}

        <AddToCart product={product} className="mt-3 w-full" />
      </div>
    </Surface>
  );
}

function cnStock(inStock: boolean): string {
  return inStock
    ? "font-mono text-[10px] uppercase tracking-widest text-ink-soft"
    : "border-2 border-ink bg-brand px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-surface";
}
