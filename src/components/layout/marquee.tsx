"use client";

import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";

/**
 * Retro marquee strip — mustard band with 2px ink rails.
 * Content loops seamlessly (two identical copies, translateX -50%).
 * Respects prefers-reduced-motion via the global kill-switch.
 */
export function MarqueeStrip() {
  const { t } = useLanguage();
  const site = UI.site as Record<string, string>;

  return (
    <div
      dir="ltr"
      aria-hidden
      data-hero="marquee"
      className="select-none overflow-hidden border-y-2 border-ink bg-mustard py-2"
    >
      <div className="flex w-max animate-marquee whitespace-nowrap">
        {[0, 1].map((copy) => (
          <span
            key={copy}
            className="pe-8 font-mono text-xs font-semibold tracking-[0.3em] text-ink"
          >
            BYTE · DIGITAL FOOD CULTURE · {t(site, "tagline")} · 0010 · 0110 ·&nbsp;
          </span>
        ))}
      </div>
    </div>
  );
}
