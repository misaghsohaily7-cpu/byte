"use client";

/**
 * BYTE BOTTOM NAV (R6 STEP C) — the phone key deck, mobile only (<768px).
 *
 * Five destinations — HOME · RECIPES · TOOLS · SHOP · ME — as physical
 * retro keys with 8×8 pixel sprites (nav-sprites.tsx). The active section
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
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { cn } from "@/lib/utils";
import { NavSprite, type NavSpriteName } from "@/components/pixel/nav-sprites";

const ITEMS = [
  { key: "home", to: "/", sprite: "home", accent: "red" },
  { key: "recipes", to: "/recipes", sprite: "recipes", accent: "crust" },
  { key: "tools", to: "/tools", sprite: "tools", accent: "leaf" },
  { key: "shop", to: "/shop", sprite: "shop", accent: "mustard" },
  { key: "me", to: "/me", sprite: "me", accent: "red" },
] as const satisfies readonly {
  key: string;
  to: string;
  sprite: NavSpriteName;
  accent: "red" | "crust" | "leaf" | "mustard";
}[];

export function BottomNav() {
  const { t } = useLanguage();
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

  /* dock on scroll-down, return on scroll-up (8px thresholds) */
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY.current;
      if (y < 96) setHidden(false);
      else if (dy > 8) setHidden(true);
      else if (dy < -8) setHidden(false);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* the keyboard covers the deck — dock while a field is focused */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onVV = () => {
      if (window.innerHeight - vv.height > 120) {
        setHidden(true);
      } else {
        setHidden(false);
        lastY.current = window.scrollY;
      }
    };
    vv.addEventListener("resize", onVV);
    return () => vv.removeEventListener("resize", onVV);
  }, []);

  return (
    <nav
      aria-label={t(footerUi, "menu")}
      className={cn(
        "no-print fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-cream transition-transform duration-200 md:hidden",
        hidden ? "translate-y-full" : "translate-y-0",
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl gap-1 p-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
        {ITEMS.map((item) => {
          const active =
            item.key === "home" ? pathname === "/" : pathname.startsWith(item.to);
          return (
            <Link
              key={item.key}
              href={item.to}
              aria-current={active ? "page" : undefined}
              data-accent={item.accent}
              className={cn(
                "nav-item flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-none border-2 border-ink font-mono text-[10px] font-bold uppercase tracking-widest",
                active
                  ? "translate-x-0.5 translate-y-0.5 bg-ink text-cream shadow-none"
                  : "btn-key bg-surface text-ink hover:bg-surface-dim",
              )}
            >
              <NavSprite name={item.sprite} />
              <span className="leading-none">{t(ui, item.key)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
