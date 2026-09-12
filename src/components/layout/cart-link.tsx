"use client";

/**
 * P1 — header cart affordance. Links to /cart with the mono COUNT badge.
 * The badge is CLIENT-MOUNTED ONLY: `useCart().count` comes from
 * useSyncExternalStore whose server snapshot is the empty cart, so the SSR
 * markup never carries a badge (zero hydration mismatch) and it appears
 * post-hydration. Hidden at 0.
 */

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { cn } from "@/lib/utils";

export function CartLink({ className }: { className?: string }) {
  const { isFa } = useLanguage();
  const cartUi = UI.cart as Record<string, string> | undefined;
  const pathname = usePathname();
  const { count } = useCart();
  const label = cartUi ? (isFa ? cartUi.label_fa : cartUi.label_en) : "Cart";
  const onCart = pathname === "/cart";

  return (
    <Link
      href="/cart"
      aria-label={`${label} (${count})`}
      aria-current={onCart ? "page" : undefined}
      className={cn(
        "relative flex h-12 w-12 items-center justify-center border-2 border-ink shadow-hard-sm",
        onCart ? "bg-ink text-cream" : "bg-surface text-ink hover:bg-surface-dim",
        className,
      )}
    >
      <ShoppingBag className="h-4 w-4" aria-hidden />
      {count > 0 && (
        <span
          dir="ltr"
          className="absolute -top-1.5 -end-1.5 flex h-5 min-w-5 items-center justify-center border border-ink bg-mustard px-0.5 font-mono text-[10px] font-bold leading-none text-ink"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
