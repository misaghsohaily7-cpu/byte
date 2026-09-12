"use client";

/**
 * P1 — ADD TO CART control, shared by /shop cards and /shop/[slug].
 * Out of the cart: one retro ADD button (honest: disabled when out of
 * stock). In the cart: it BECOMES the stepper — − qty + (− at 1 removes the
 * line). Adds fire the bilingual toast. Qty clamp 1–99 lives in cart-math.
 * `nested` = rendered inside an interactive card link → swallow clicks.
 */

import { Minus, Plus, ShoppingBag } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI, type Product } from "@/data/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/* D1: press physics on the token clock (--dur-press) + chip FLOOR 38px
   (steppers ride the 40px --sp-10 step — never a value between steps). */
const BTN =
  "border-2 border-ink font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm transition-[transform,box-shadow] duration-[var(--dur-press)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none";

export function AddToCart({
  product,
  nested = false,
  className,
}: {
  product: Product;
  nested?: boolean;
  className?: string;
}) {
  const { isFa } = useLanguage();
  const ui = UI.cart as Record<string, string>;
  const { qtyOf, add, setQty } = useCart();
  const { toast } = useToast();

  const qty = qtyOf(product.slug);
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
        disabled={!product.in_stock}
        aria-disabled={!product.in_stock}
        onClick={(e) => {
          swallow(e);
          if (!product.in_stock) return;
          add(product.slug);
          toast({
            description: isFa
              ? `${ui.added_fa} ${isFa ? product.name_fa : product.name_en}`
              : `${ui.added_en} — ${product.name_en}`,
          });
        }}
        title={!product.in_stock ? (isFa ? "ناموجود" : "Out of stock") : undefined}
        className={cn(
          BTN,
          "flex min-h-[var(--sp-10)] items-center justify-center gap-1.5 px-3 py-1.5",
          product.in_stock ? "bg-mustard text-ink" : "cursor-not-allowed bg-surface-dim text-ink-soft",
          className,
        )}
      >
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
        {isFa ? "افزودن به سبد" : "ADD TO CART"}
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
        className={cn(BTN, "flex w-[var(--sp-10)] items-center justify-center border-none bg-surface shadow-none active:translate-none hover:bg-surface-dim")}
      >
        <Minus className="h-3.5 w-3.5" aria-hidden />
      </button>
      <span
        dir="ltr"
        aria-label={`${isFa ? ui.qty_aria_fa : ui.qty_aria_en}: ${qty}`}
        className="flex min-w-9 items-center justify-center border-x-2 border-ink bg-mustard px-1 font-mono text-xs font-bold text-ink"
      >
        {qty}
      </span>
      <button
        type="button"
        aria-label={isFa ? ui.inc_aria_fa : ui.inc_aria_en}
        disabled={qty >= 99}
        onClick={(e) => {
          swallow(e);
          setQty(product.slug, Math.min(99, qty + 1));
        }}
        className={cn(BTN, "flex w-[var(--sp-10)] items-center justify-center border-none bg-surface shadow-none active:translate-none hover:bg-surface-dim disabled:opacity-40")}
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
