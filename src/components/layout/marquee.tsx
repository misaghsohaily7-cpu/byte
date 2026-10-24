"use client";

import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";

/**
 * Retro marquee strip — mustard band with 2px ink rails.
 * One phrase travels across the full strip before restarting at its edge.
 * Respects prefers-reduced-motion via the global kill-switch.
 */
export function MarqueeStrip() {
  const { t, isFa } = useLanguage();
  const site = UI.site as Record<string, string>;

  return (
    <div
      dir="ltr"
      aria-hidden
      data-hero="marquee"
      className="select-none overflow-hidden border-y-2 border-ink bg-mustard py-2"
    >
      <div className="flex w-max animate-marquee whitespace-nowrap">
          <span
            className={`font-semibold text-ink ${isFa ? "font-sans text-sm tracking-normal" : "font-mono text-xs uppercase tracking-[0.3em]"}`}
          >
            <span dir={isFa ? "rtl" : "ltr"}>
              {t(site, "tagline")}
            </span>
          </span>
      </div>
    </div>
  );
}
