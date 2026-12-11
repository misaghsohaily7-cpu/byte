"use client";

import Link from "next/link";
import { BadgeCheck, Package, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { ImageFrame } from "@/components/retro/image-frame";
import { TagChip } from "@/components/retro/tag-chip";
import { AddToCart } from "@/components/retro/add-to-cart";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";
import { FavoriteButton } from "@/components/retro/favorite-button";

/**
 * PANTRY product card — links to /shop/:slug with clean cover media or
 * vertical-tinted fallback, concise Persian typography, honest stock badge,
 * price, and primary AddToCart button.
 */
export function ProductCard({ product }: { product: Product }) {
  const { getVertical, getVerticalDisplayName } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const pUi = UI.product as Record<string, string>;
  const vertical = product.vertical ? getVertical(product.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const price = (isFa ? product.price_fa : product.price_en) ?? (isFa ? "نیازمند بررسی" : "Needs review");
  const inStock = product.in_stock;
  const coverImage = [product.image, ...(product.images ?? [])].find(
    (src): src is string => Boolean(src && src.trim() && !isPlaceholderImage(src)),
  );

  return (
    <Surface
      {...color.data}
      variant="raised"
      interactive
      className="product-card group relative flex h-full flex-col overflow-hidden border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-surface shadow-hard focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <Link href={`/shop/${product.slug}`} aria-label={isFa ? product.name_fa : product.name_en} className="relative block overflow-hidden">
        {coverImage ? (
          <ImageFrame
            src={coverImage}
            alt={isFa ? product.name_fa : product.name_en}
            aspect="aspect-[16/10]"
            className="rounded-none border-0 border-b-2 border-border [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
          />
        ) : (
          <div
            {...color.data}
            className="flex aspect-[16/10] items-center justify-center border-b-2 border-border bg-[var(--vertical-muted)]"
          >
            <Package
              aria-hidden
              className="h-14 w-14 text-[var(--vertical-primary)] transition-transform group-hover:scale-110"
            />
            <span
              dir="rtl"
              className={cn(
                "ms-2 max-w-[16ch] text-[var(--color-vertical-muted-text)]",
                isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] uppercase tracking-widest",
              )}
            >
              {(product.vertical && getVerticalDisplayName(product.vertical, isFa ? "fa" : "en")) || ""}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute top-2.5 start-2.5 z-10 flex items-center gap-1.5">
          <Badge
            variant="vertical"
            size="sm"
            dir={isFa ? "rtl" : "ltr"}
            {...color.data}
            className={cn("shadow-hard-xs font-bold", color.chip)}
          >
            {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : product.vertical}
          </Badge>
        </div>
        <span className="sr-only">{isFa ? product.name_fa : product.name_en}</span>
      </Link>
      <FavoriteButton slug={product.slug} type="product" />

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <Link
          href={`/shop/${product.slug}`}
          className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
        >
          <div className="flex items-center justify-between gap-2">
            {inStock ? (
              <span
                className={cn(
                  "font-semibold text-leaf-deep",
                  isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-widest",
                )}
              >
                {t(ui, "stock_in")}
              </span>
            ) : (
              <Badge variant="solidBrand" size="sm" dir={isFa ? "rtl" : "ltr"} className="font-bold">
                {t(pUi, "stock_out")}
              </Badge>
            )}
          </div>

          <h3 className="mt-2 font-display text-base font-bold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-lg">
            {isFa ? product.name_fa : product.name_en}
          </h3>
          <p className="body-fa mt-1.5 flex-1 text-sm leading-6 text-ink-soft">
            {isFa ? product.blurb_fa : product.blurb_en}
          </p>
        </Link>

        {product.tags.length > 0 && (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
            {product.tags.slice(0, 3).map((tag) => (
              <TagChip key={tag} slug={tag} />
            ))}
          </div>
        )}

        <Link
          href={`/shop/${product.slug}`}
          className="mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <div className="flex items-baseline justify-between gap-2 border-t-2 border-line pt-3">
            <span
              className={cn(
                "text-ink-soft",
                isFa ? "font-body text-xs font-medium" : "font-mono text-[10px] uppercase tracking-widest",
              )}
            >
              {t(ui, "price_label")}
            </span>
            <p className={cn("font-bold text-ink", isFa ? "font-display text-base" : "font-mono text-sm")}>
              {price}
            </p>
          </div>
        </Link>

        <div className="mt-2.5 flex items-center">
          {product.partner ? (
            <Link
              href={`/partners/${product.partner.slug}`}
              className={cn(
                "inline-flex max-w-full items-center gap-1.5 rounded-base border border-brand/40 bg-brand/10 px-2.5 py-1 text-brand-deep transition-colors hover:bg-brand/20",
                isFa ? "font-body text-xs font-bold" : "font-mono text-[10px] font-bold uppercase tracking-wider",
              )}
            >
              <Store className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">
                {isFa ? `فروشنده: ${product.partner.name}` : `Sold by ${product.partner.name}`}
              </span>
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-brand-deep" aria-hidden />
            </Link>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-base border border-border/30 bg-surface-dim px-2.5 py-1 text-ink-soft",
                isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] font-bold uppercase tracking-wider",
              )}
            >
              <Store className="h-3.5 w-3.5 shrink-0 text-leaf-deep" aria-hidden />
              <span>{isFa ? "عرضه مستقیم بایت" : "Official BYTE Store"}</span>
            </span>
          )}
        </div>

        <AddToCart product={product} className="mt-3 w-full" />
      </div>
    </Surface>
  );
}
