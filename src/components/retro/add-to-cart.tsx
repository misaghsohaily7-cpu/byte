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
import { UI, type Product } from "@/data/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { pixelBurst } from "@/lib/motion";

/* D1: chip FLOOR 40px (steppers ride the --sp-10 step — never a value
   between steps). R1/P4: press physics come from the canonical
   .pressable-sm utility (see globals.css) — never ad-hoc translate. */
const BTN =
  "border-2 border-ink font-mono text-[10px] font-bold uppercase tracking-widest";

export function AddToCart({
  product,
  nested = false,
  showCartLink = true,
  disableIncrement = false,
  className,
}: {
  product: Product;
  nested?: boolean;
  showCartLink?: boolean;
  disableIncrement?: boolean;
  className?: string;
}) {
  const { isFa } = useLanguage();
  const ui = UI.cart as Record<string, string>;
  const { items, qtyOf, add, setQty } = useCart();
  const { toast } = useToast();

  const qty = qtyOf(product.slug);
  const cartItem = items.find((item) => item.slug === product.slug);
  const currentPrice = product.price_toman && /^[1-9][0-9]{0,14}$/.test(product.price_toman)
    ? product.price_toman
    : null;
  const needsPriceReview = qty > 0 && (!currentPrice || cartItem?.unitPriceToman !== currentPrice);
  const incrementDisabled = qty >= 99 || disableIncrement || needsPriceReview || !product.in_stock;
  const swallow = (e: React.MouseEvent) => {
    if (nested) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  if (qty === 0) {
    return (
      <button
        type="button"
        disabled={!product.in_stock || !currentPrice}
        aria-disabled={!product.in_stock || !currentPrice}
        onClick={(e) => {
          swallow(e);
          if (!product.in_stock || !currentPrice) return;
          void pixelBurst(e.currentTarget);
          add(product.slug, 1, currentPrice);
          toast({
            description: isFa
              ? `${ui.added_fa} ${isFa ? product.name_fa : product.name_en}`
              : `${ui.added_en} — ${product.name_en}`,
          });
        }}
        title={!product.in_stock
          ? (isFa ? "ناموجود" : "Out of stock")
          : !currentPrice
            ? (isFa ? "قیمت عددی تأییدشده ثبت نشده" : "No verified numeric price")
            : undefined}
        className={cn(
          BTN,
          "pressable-sm flex min-h-[var(--sp-10)] items-center justify-center gap-1.5 px-3 py-1.5",
          product.in_stock && currentPrice ? "bg-mustard text-ink-on-accent" : "cursor-not-allowed bg-surface-dim text-ink-soft",
          className,
        )}
      >
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
        {!product.in_stock ? (isFa ? "ناموجود" : "OUT OF STOCK") : !currentPrice ? (isFa ? "قیمت اعلام نشده" : "PRICE NOT SET") : (isFa ? "افزودن به سبد" : "ADD TO CART")}
      </button>
    );
  }

  return (
    <div
      className={cn("flex min-h-[var(--sp-10)] items-stretch border-2 border-ink bg-cream shadow-hard-sm", className)}
      onClick={nested ? (e) => e.stopPropagation() : undefined}
    >
      <button
        type="button"
        aria-label={isFa ? ui.dec_aria_fa : ui.dec_aria_en}
        onClick={(e) => {
          swallow(e);
          if (qty <= 1) setQty(product.slug, 0); // − at 1 → line out
          else setQty(product.slug, qty - 1);
        }}
        className={cn(BTN, "flex w-[var(--sp-10)] items-center justify-center border-none bg-surface hover:bg-surface-dim")}
      >
        <Minus className="h-3.5 w-3.5" aria-hidden />
      </button>
      <span
        dir="ltr"
        aria-label={`${isFa ? ui.qty_aria_fa : ui.qty_aria_en}: ${qty}`}
        className="flex min-w-9 items-center justify-center border-x-2 border-ink bg-mustard px-1 font-mono text-xs font-bold text-ink-on-accent"
      >
        {qty}
      </span>
      <button
        type="button"
        aria-label={isFa ? ui.inc_aria_fa : ui.inc_aria_en}
        disabled={incrementDisabled}
        title={needsPriceReview ? (isFa ? "ابتدا قیمت را در سبد بررسی و تأیید کنید" : "Review and confirm the price in your cart first") : undefined}
        onClick={(e) => {
          swallow(e);
          if (incrementDisabled) return;
          setQty(product.slug, Math.min(99, qty + 1));
        }}
        className={cn(BTN, "flex w-[var(--sp-10)] items-center justify-center border-none bg-surface hover:bg-surface-dim disabled:cursor-not-allowed disabled:opacity-40")}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
      {showCartLink && (
        <Link
          href="/cart"
          onClick={nested ? (event) => event.stopPropagation() : undefined}
          className="flex min-w-0 flex-1 items-center justify-center gap-1.5 border-s-2 border-ink bg-cream px-2 py-2 text-center text-xs font-bold text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ink"
        >
          <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />
          <span>{isFa ? "رفتن به سبد" : "VIEW CART"}</span>
        </Link>
      )}
    </div>
  );
}
