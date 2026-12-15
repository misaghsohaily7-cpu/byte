"use client";

/**
 * P1 — ADD TO CART control, shared by /shop cards and /shop/[slug].
 * Out of the cart: one retro ADD button (honest: disabled when out of
 * stock). In the cart: it BECOMES the stepper — − qty + (− at 1 removes the
 * line). Adds fire the bilingual toast. Qty clamp 1–99 lives in cart-math.
 * `nested` = rendered inside an interactive card link → swallow clicks.
 */

import { Minus, Plus, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, type ProductVariant } from "@/data/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pixelBurst } from "@/lib/motion";

export function AddToCart({
  product,
  variant = null,
  nested = false,
  showCartLink = true,
  disableIncrement = false,
  className,
}: {
  product: Product;
  variant?: ProductVariant | null;
  nested?: boolean;
  showCartLink?: boolean;
  disableIncrement?: boolean;
  className?: string;
}) {
  const { isFa } = useLanguage();
  const ui = UI.cart as Record<string, string>;
  const { items, qtyOf, add, selectVariant, setQty } = useCart();
  const { toast } = useToast();

  const qty = qtyOf(product.slug);
  const cartItem = items.find((item) => item.slug === product.slug);
  const effectiveInStock = variant ? variant.in_stock : product.in_stock;
  const rawPrice = variant ? variant.price_toman : product.price_toman;
  const currentPrice = rawPrice && /^[1-9][0-9]{0,14}$/.test(rawPrice)
    ? rawPrice
    : null;
  const effectiveSnapshot = cartItem?.variantId
    ? (cartItem.variantPriceToman ?? cartItem.unitPriceToman)
    : cartItem?.unitPriceToman;
  const variantMismatch = Boolean(qty > 0 && variant && cartItem?.variantId !== variant.id);
  const needsPriceReview = qty > 0 && !variantMismatch && (!currentPrice || effectiveSnapshot !== currentPrice);
  const incrementDisabled = qty >= 99 || disableIncrement || needsPriceReview || !effectiveInStock;
  const swallow = (e: React.MouseEvent) => {
    if (nested) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  if (qty === 0 || variantMismatch) {
    return (
      <Button
        type="button"
        size="sm"
        variant={effectiveInStock && currentPrice ? "mustard" : "outline"}
        disabled={!effectiveInStock || !currentPrice}
        aria-disabled={!effectiveInStock || !currentPrice}
        onClick={(e) => {
          swallow(e);
          if (!effectiveInStock || !currentPrice) return;
          void pixelBurst(e.currentTarget);
          const selection = variant
            ? {
                variantId: variant.id,
                variantNameFa: variant.name_fa,
                variantNameEn: variant.name_en,
                variantPriceToman: currentPrice,
              }
            : null;
          if (variantMismatch && selection) {
            selectVariant(product.slug, selection);
            toast({
              description: isFa
                ? `مدل انتخابی به «${variant!.name_fa}» تغییر کرد.`
                : `Cart variant switched to "${variant!.name_en}".`,
            });
            return;
          }
          add(product.slug, 1, currentPrice, selection);
          const label = variant
            ? `${isFa ? product.name_fa : product.name_en} (${isFa ? variant.name_fa : variant.name_en})`
            : (isFa ? product.name_fa : product.name_en);
          toast({
            description: isFa
              ? `${ui.added_fa} ${label}`
              : `${ui.added_en} — ${label}`,
          });
        }}
        title={!effectiveInStock
          ? (isFa ? "ناموجود" : "Out of stock")
          : !currentPrice
            ? (isFa ? "قیمت عددی تأییدشده ثبت نشده" : "No verified numeric price")
            : undefined}
        className={cn(
          "min-h-11 px-3 text-[10px] sm:min-h-[var(--sp-10)]",
          !(effectiveInStock && currentPrice) && "bg-surface-dim text-ink-soft",
          className,
        )}
      >
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
        {!effectiveInStock
          ? (isFa ? "ناموجود" : "OUT OF STOCK")
          : !currentPrice
            ? (isFa ? "قیمت اعلام نشده" : "PRICE NOT SET")
            : variantMismatch
              ? (isFa ? "تغییر مدل در سبد" : "SWITCH VARIANT")
              : (isFa ? "افزودن به سبد" : "ADD TO CART")}
      </Button>
    );
  }

  return (
    <div
      className={cn("flex min-h-11 items-stretch overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-sm sm:min-h-[var(--sp-10)]", className)}
      onClick={nested ? (e) => e.stopPropagation() : undefined}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={isFa ? ui.dec_aria_fa : ui.dec_aria_en}
        onClick={(e) => {
          swallow(e);
          if (qty <= 1) setQty(product.slug, 0); // − at 1 → line out
          else setQty(product.slug, qty - 1);
        }}
        className="h-auto min-h-[var(--sp-10)] w-[var(--sp-10)] rounded-none border-0 bg-surface shadow-none hover:bg-surface-dim"
      >
        <Minus className="h-3.5 w-3.5" aria-hidden />
      </Button>
      <span
        dir="ltr"
        aria-label={`${isFa ? ui.qty_aria_fa : ui.qty_aria_en}: ${qty}`}
        className="flex min-w-9 items-center justify-center border-x-2 border-border bg-mustard px-1 font-mono text-xs font-bold text-ink-on-accent"
      >
        {qty}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={isFa ? ui.inc_aria_fa : ui.inc_aria_en}
        disabled={incrementDisabled}
        title={needsPriceReview ? (isFa ? "ابتدا قیمت را در سبد بررسی و تأید کنید" : "Review and confirm the price in your cart first") : undefined}
        onClick={(e) => {
          swallow(e);
          if (incrementDisabled) return;
          setQty(product.slug, Math.min(99, qty + 1));
        }}
        className="h-auto min-h-[var(--sp-10)] w-[var(--sp-10)] rounded-none border-0 bg-surface shadow-none hover:bg-surface-dim"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </Button>
      {showCartLink && (
        <Link
          href="/cart"
          onClick={nested ? (event) => event.stopPropagation() : undefined}
          className="flex min-w-0 flex-1 items-center justify-center gap-1.5 border-s-2 border-border bg-cream px-2 py-2 text-center text-xs font-bold text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ink"
        >
          <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />
          <span>{isFa ? "رفتن به سبد" : "VIEW CART"}</span>
        </Link>
      )}
    </div>
  );
}
