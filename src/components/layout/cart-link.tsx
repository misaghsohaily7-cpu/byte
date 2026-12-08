"use client";

/**
 * P1 — header cart affordance. Links to /cart with the localized COUNT badge.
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
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

export function CartLink({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { isFa } = useLanguage();
  const cartUi = UI.cart as Record<string, string> | undefined;
  const pathname = usePathname();
  const { count } = useCart();
  const label = cartUi ? (isFa ? cartUi.label_fa : cartUi.label_en) : "Cart";
  const onCart = pathname === "/cart";
  const countLabel = isFa ? toPersianDigits(String(count)) : count;

  return (
    <Button
      asChild
      variant="outline"
      size="icon"
      className={cn(
        "relative size-12 rounded-base border-2 border-border bg-secondary-background text-foreground shadow-hard-sm pressable-sm",
        "hover:bg-mustard hover:text-ink-on-accent hover:[&>svg]:text-ink-on-accent focus-visible:ring-[var(--vertical-accent)]",
        onCart && "bg-mustard text-ink-on-accent shadow-none",
        className,
      )}
    >
      <Link
        href="/cart"
        aria-label={`${label} (${count})`}
        title={label}
        aria-current={onCart ? "page" : undefined}
      >
        <ShoppingBag className="h-5 w-5 text-leaf" aria-hidden />
        {showLabel && <span className="text-xs font-semibold">{label}</span>}
        {count > 0 && (
          <span
            dir="ltr"
            className="absolute -top-1.5 -end-1.5 flex h-5 min-w-5 items-center justify-center rounded-base border-2 border-border bg-mustard px-1 font-mono text-[10px] font-bold leading-none text-ink-on-accent"
          >
            {countLabel}
          </span>
        )}
      </Link>
    </Button>
  );
}
