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
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CartLink({ className }: { className?: string }) {
  const { isFa } = useLanguage();
  const cartUi = UI.cart as Record<string, string> | undefined;
  const pathname = usePathname();
  const { count } = useCart();
  const label = cartUi ? (isFa ? cartUi.label_fa : cartUi.label_en) : "Cart";
  const onCart = pathname === "/cart";

  return (
    <Button
      asChild
      variant="outline"
      size="icon"
      className={cn(
        "relative size-12 rounded-none border-2 border-ink bg-surface text-ink shadow-hard-sm pressable-sm",
        "hover:bg-surface-dim focus-visible:ring-[var(--vertical-accent)]",
        onCart && "bg-[var(--vertical-muted)] text-[var(--vertical-primary)]",
        className,
      )}
    >
      <Link href="/cart" aria-label={`${label} (${count})`} aria-current={onCart ? "page" : undefined}>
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
    </Button>
  );
}
