"use client";

import Link from "next/link";
import { BadgeCheck, Package, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { TagChip } from "@/components/retro/tag-chip";
import { AddToCart } from "@/components/retro/add-to-cart";
import { Badge } from "@/components/ui/badge";
import { FavoriteButton } from "@/components/retro/favorite-button";
import { ByteCard } from "@/components/retro/byte-card";

/**
 * PANTRY product card built on the universal ByteCard shell — links to /shop/:slug
 * with 4:3 cover photo or vertical-tinted fallback, stock pill, price, and AddToCart.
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
  const title = isFa ? product.name_fa : product.name_en;

  return (
    <ByteCard
      className="product-card"
      href={`/shop/${product.slug}`}
      ariaLabel={title}
      verticalColor={vertical?.color ?? "mustard"}
      isFa={isFa}
      photoSrc={coverImage ?? null}
      photoAlt={title}
      mediaFallback={
        <div
          {...color.data}
          className="flex h-full w-full items-center justify-center bg-[var(--vertical-muted)]"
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
      }
      topStartBadges={
        <Badge
          variant="vertical"
          size="sm"
          dir={isFa ? "rtl" : "ltr"}
          {...color.data}
          className={cn("font-bold shadow-hard-xs", color.chip)}
        >
          {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : product.vertical}
        </Badge>
      }
      bottomStartPill={
        inStock ? (
          <span
            className={cn(
              "inline-flex items-center rounded-base border border-border bg-surface/95 px-2 py-0.5 font-semibold text-leaf-deep shadow-hard-xs",
              isFa ? "font-body text-[11px]" : "font-mono text-[10px] uppercase tracking-widest",
            )}
          >
            {t(ui, "stock_in")}
          </span>
        ) : (
          <Badge variant="solidBrand" size="sm" dir={isFa ? "rtl" : "ltr"} className="font-bold shadow-hard-xs">
            {t(pUi, "stock_out")}
          </Badge>
        )
      }
      topEndAction={<FavoriteButton slug={product.slug} type="product" />}
      title={title}
      description={isFa ? product.blurb_fa : product.blurb_en}
      afterBody={
        <>
          {product.tags.length > 0 && (
            <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
              {product.tags.slice(0, 3).map((tag) => (
                <TagChip key={tag} slug={tag} />
              ))}
            </div>
          )}

          <Link
            href={`/shop/${product.slug}`}
            className="mt-3.5 block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <div className="flex items-baseline justify-between gap-2 border-t-2 border-line pt-2.5">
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
        </>
      }
    />
  );
}
