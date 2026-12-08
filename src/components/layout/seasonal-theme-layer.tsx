"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import {
  SeasonalCursorGlyph,
  SeasonalParticleSvg,
} from "@/components/layout/seasonal-svg";
import { getSeasonalThemeMeta } from "@/lib/seasonal-themes";
import type { SiteConfig } from "@/lib/site-config";

type ParticleSlot = {
  left: string;
  delay: string;
  dur: string;
  sizeClass: string;
  opacityClass: string;
  variant: 0 | 1 | 2;
  sway: "a" | "b";
};

/** 18 multi-depth vector particles distributed across the full viewport with negative phase delays so the field is live immediately. */
const PARTICLE_SLOTS: readonly ParticleSlot[] = [
  { left: "3%", delay: "-1.2s", dur: "11s", sizeClass: "size-6 sm:size-7", opacityClass: "opacity-90", variant: 0, sway: "a" },
  { left: "9%", delay: "-6.4s", dur: "14s", sizeClass: "size-4 sm:size-5", opacityClass: "opacity-75", variant: 2, sway: "b" },
  { left: "15%", delay: "-3.1s", dur: "12.5s", sizeClass: "size-5 sm:size-6", opacityClass: "opacity-85", variant: 1, sway: "a" },
  { left: "21%", delay: "-8.8s", dur: "15s", sizeClass: "size-4", opacityClass: "opacity-70", variant: 0, sway: "b" },
  { left: "27%", delay: "-2.0s", dur: "10.5s", sizeClass: "size-6 sm:size-7", opacityClass: "opacity-90", variant: 2, sway: "a" },
  { left: "33%", delay: "-9.5s", dur: "13s", sizeClass: "size-5", opacityClass: "opacity-80", variant: 1, sway: "b" },
  { left: "39%", delay: "-4.6s", dur: "12s", sizeClass: "size-6", opacityClass: "opacity-85", variant: 0, sway: "a" },
  { left: "45%", delay: "-11.0s", dur: "14.5s", sizeClass: "size-4 sm:size-5", opacityClass: "opacity-75", variant: 2, sway: "b" },
  { left: "52%", delay: "-1.8s", dur: "11.5s", sizeClass: "size-6 sm:size-7", opacityClass: "opacity-90", variant: 1, sway: "a" },
  { left: "58%", delay: "-7.3s", dur: "13.5s", sizeClass: "size-4", opacityClass: "opacity-70", variant: 0, sway: "b" },
  { left: "64%", delay: "-5.1s", dur: "10.8s", sizeClass: "size-5 sm:size-6", opacityClass: "opacity-85", variant: 2, sway: "a" },
  { left: "70%", delay: "-10.2s", dur: "14s", sizeClass: "size-5", opacityClass: "opacity-80", variant: 1, sway: "b" },
  { left: "76%", delay: "-2.7s", dur: "12s", sizeClass: "size-6 sm:size-7", opacityClass: "opacity-90", variant: 0, sway: "a" },
  { left: "82%", delay: "-8.1s", dur: "13s", sizeClass: "size-4 sm:size-5", opacityClass: "opacity-75", variant: 2, sway: "b" },
  { left: "87%", delay: "-4.0s", dur: "11.2s", sizeClass: "size-5 sm:size-6", opacityClass: "opacity-85", variant: 1, sway: "a" },
  { left: "92%", delay: "-9.8s", dur: "14.8s", sizeClass: "size-4", opacityClass: "opacity-75", variant: 0, sway: "b" },
  { left: "96%", delay: "-6.0s", dur: "12.8s", sizeClass: "size-5 sm:size-6", opacityClass: "opacity-85", variant: 2, sway: "a" },
  { left: "49%", delay: "-12.6s", dur: "15.5s", sizeClass: "size-5", opacityClass: "opacity-80", variant: 0, sway: "b" },
];

export function SeasonalThemeLayer({
  seasonal,
}: {
  seasonal?: SiteConfig["seasonal"];
}) {
  const { isFa } = useLanguage();
  const [dismissedTheme, setDismissedTheme] = useState<string>("");

  const theme = seasonal?.theme ?? "none";

  useEffect(() => {
    const root = document.documentElement;
    if (theme !== "none") {
      root.setAttribute("data-seasonal", theme);
    } else {
      root.removeAttribute("data-seasonal");
    }
    window.dispatchEvent(new CustomEvent("byte:seasonal-change", { detail: { theme } }));
    return () => {
      root.removeAttribute("data-seasonal");
      window.dispatchEvent(new CustomEvent("byte:seasonal-change", { detail: { theme: "none" } }));
    };
  }, [theme]);

  if (theme === "none") return null;

  const meta = getSeasonalThemeMeta(theme);
  const message =
    (isFa ? seasonal?.customMessageFa : seasonal?.customMessageEn)?.trim() ||
    (isFa ? meta.defaultBannerFa : meta.defaultBannerEn);
  const showBanner = Boolean(seasonal?.showBanner) && Boolean(message) && dismissedTheme !== theme;
  const showEffects = Boolean(seasonal?.showEffects);
  const ctaHref = seasonal?.ctaHref?.trim() ?? "";
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <>
      {showEffects && (
        <div
          aria-hidden="true"
          className="no-print pointer-events-none fixed inset-0 z-[25] overflow-hidden select-none motion-reduce:hidden"
        >
          {PARTICLE_SLOTS.map((slot, index) => (
            <span
              key={`${theme}-${index}`}
              className={`byte-seasonal-particle absolute -top-10 ${slot.sizeClass} ${slot.opacityClass}`}
              data-sway={slot.sway}
              style={{
                left: slot.left,
                animationDelay: slot.delay,
                animationDuration: slot.dur,
              }}
            >
              <SeasonalParticleSvg theme={theme} variant={slot.variant} className="size-full" />
            </span>
          ))}
        </div>
      )}

      {showBanner && (
        <div
          role="region"
          aria-label={isFa ? meta.nameFa : meta.nameEn}
          className="no-print relative z-30 border-b-2 border-border bg-[var(--seasonal-banner-bg,var(--color-mustard))] text-[var(--seasonal-banner-fg,var(--color-ink-on-accent))]"
        >
          <div className="h-1 w-full bg-[image:var(--seasonal-stripe)]" aria-hidden="true" />
          <div className="mx-auto flex w-full max-w-[var(--shell-page)] items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2.5 text-center text-xs font-bold sm:text-[13px]">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm border border-border bg-cream/95 p-0.5 shadow-hard-sm" aria-hidden="true">
                <SeasonalCursorGlyph theme={theme} className="size-full" />
              </span>
              <span className="truncate">{message}</span>
              {ctaHref && (
                <Link
                  href={ctaHref}
                  className="inline-flex shrink-0 items-center gap-1 rounded-base border border-current/45 bg-surface/20 px-2.5 py-0.5 text-[11px] font-bold transition-colors hover:bg-surface/35"
                >
                  <span>{isFa ? "مشاهده" : "Explore"}</span>
                  <Arrow className="size-3" aria-hidden />
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDismissedTheme(theme)}
              aria-label={isFa ? "بستن نوار مناسبتی" : "Dismiss seasonal banner"}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm transition-colors hover:bg-surface/25"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
