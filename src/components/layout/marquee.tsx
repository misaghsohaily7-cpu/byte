"use client";

import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";

/**
 * Retro marquee strip — continuous dual-track Neobrutalism ticker with 2px border rails.
 * Respects prefers-reduced-motion cleanly (static first track, hidden duplicate).
 */
export function MarqueeStrip() {
  const { t, isFa } = useLanguage();
  const site = UI.site as Record<string, string>;
  const itemTextClass = isFa
    ? "font-sans text-sm font-semibold tracking-normal text-ink-on-accent"
    : "font-mono text-xs font-bold uppercase tracking-[0.25em] text-ink-on-accent";

  const tickerItems = [
    t(site, "tagline"),
    "BYTE.FOOD",
    isFa ? "دستورها مثل کد نوشته می‌شوند" : "RECIPES WRITTEN AS CODE",
    "SYSTEMS × FLAVOR",
  ];

  const renderTrack = () =>
    tickerItems.map((entry, idx) => (
      <span key={idx} className="inline-flex items-center gap-6 px-3">
        <span dir={idx === 0 || idx === 2 ? (isFa ? "rtl" : "ltr") : "ltr"} className={itemTextClass}>
          {entry}
        </span>
        <span aria-hidden className="size-1.5 shrink-0 rounded-[2px] bg-ink-on-accent/65" />
      </span>
    ));

  return (
    <div
      dir="ltr"
      aria-hidden
      data-hero="marquee"
      className="relative flex w-full select-none overflow-hidden border-y-2 border-border bg-mustard py-2"
    >
      <div className="flex min-w-full shrink-0 animate-nb-marquee items-center justify-around whitespace-nowrap motion-reduce:animate-none">
        {renderTrack()}
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 flex min-w-full shrink-0 animate-nb-marquee2 items-center justify-around whitespace-nowrap py-2 motion-reduce:hidden"
      >
        {renderTrack()}
      </div>
    </div>
  );
}
