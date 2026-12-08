"use client";

/**
 * BYTE BOTTOM NAV (R6 STEP C) — the phone key deck, mobile only (<768px).
 *
 * Five destinations — HOME · RECIPES · TOOLS · SHOP · ME — as physical
 * retro keys with BYTE's shared Lucide line icons. The active section
 * renders PRESSED: translated (2px, 2px), hard shadow gone, ink-inverted.
 *
 * Behavior contract:
 *  - safe-area-inset padding so home-indicator devices don't clip the deck
 *  - z-40: above page content, below the mobile drawer (z-[60])
 *  - docks away on scroll-down, returns on scroll-up (thresholded so
 *    jitter can't flap it) and while the on-screen keyboard is open
 *  - the public shell reserves its height (74px + safe area) so the
 *    footer is never overlaid (see .public-shell in globals.css)
 *  - reduced motion: the global CSS kill-switch makes dock/return instant
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { localizeDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { Button } from "@/components/ui/button";

const ITEMS = [
  { key: "home", to: "/", icon: "home" },
  { key: "recipes", to: "/recipes", icon: "recipes" },
  { key: "tools", to: "/tools", icon: "tools" },
  { key: "shop", to: "/shop", icon: "shop" },
  { key: "me", to: "/me", icon: "me" },
] as const satisfies readonly {
  key: string;
  to: string;
  icon: ByteIconName;
}[];

export function BottomNav() {
  const { t, isFa } = useLanguage();
  const { count: cartCount } = useCart();
  const ui = UI.header as Record<string, string>;
  const footerUi = UI.footer as Record<string, string>;
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  /* fresh navigation → the deck always comes back (render-adjust pattern:
     reset during the render that sees the new path — no effect needed).
     lastY intentionally keeps its old value: the first scroll on the new
     page then computes a negative dy → "show", and the y<96 branch
     unhides at the top anyway. */
  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setHidden(false);
  }

  /* dock on scroll-down, return on scroll-up (8px thresholds), mobile only */
  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const vv = window.visualViewport;
    let listening = false;

    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY.current;
      if (y < 96) setHidden(false);
      else if (dy > 8) setHidden(true);
      else if (dy < -8) setHidden(false);
      lastY.current = y;
    };

    const onVV = () => {
      if (!vv) return;
      if (window.innerHeight - vv.height > 120) {
        setHidden(true);
      } else {
        setHidden(false);
        lastY.current = window.scrollY;
      }
    };

    const attach = () => {
      if (listening) return;
      listening = true;
      lastY.current = window.scrollY;
      window.addEventListener("scroll", onScroll, { passive: true });
      vv?.addEventListener("resize", onVV, { passive: true });
    };

    const detach = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("scroll", onScroll);
      vv?.removeEventListener("resize", onVV);
    };

    const syncViewport = () => {
      if (mobileQuery.matches) attach();
      else detach();
    };

    syncViewport();
    mobileQuery.addEventListener("change", syncViewport);
    return () => {
      mobileQuery.removeEventListener("change", syncViewport);
      detach();
    };
  }, []);

  return (
    <nav
      aria-label={t(footerUi, "menu")}
      className={cn(
        "no-print fixed inset-x-0 bottom-0 z-40 border-t-2 border-border bg-cream transition-transform duration-200 md:hidden",
        hidden ? "translate-y-full" : "translate-y-0",
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl gap-1 p-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
        {ITEMS.map((item) => {
          const active =
            item.key === "home" ? pathname === "/" : pathname.startsWith(item.to);
          const showCartBadge = item.key === "shop" && cartCount > 0;
          const badgeText = localizeDigits(
            cartCount > 99 ? "99+" : String(cartCount),
            isFa ? "fa" : "en",
          );
          const label = t(ui, item.key);
          return (
            <Button
              key={item.key}
              asChild
              size="sm"
              variant={active ? "default" : "outline"}
              className={cn(
                "nav-item-active flex min-h-16 flex-1 flex-col justify-center gap-1 px-1 text-[10px] tracking-widest",
                active && "bg-ink text-cream",
              )}
            >
              <Link
                href={item.to}
                aria-current={active ? "page" : undefined}
                aria-label={showCartBadge ? `${label} (${cartCount})` : undefined}
              >
                <span className="relative inline-flex items-center justify-center">
                  <ByteIcon name={item.icon} className="h-6 w-6" />
                  {showCartBadge && (
                    <span
                      aria-hidden="true"
                      className="absolute -end-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-base border border-border bg-brand-deep px-1 font-mono text-[9px] font-bold leading-none text-surface"
                    >
                      {badgeText}
                    </span>
                  )}
                </span>
                <span className="leading-none">{label}</span>
              </Link>
            </Button>
          );
        })}
      </div>
    </nav>
  );
}
