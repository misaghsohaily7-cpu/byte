"use client";

import { useEffect, useState } from "react";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { useOptionalLanguage } from "@/context/language-context";
import { cn } from "@/lib/utils";

const PRELOADER_SESSION_KEY = "byte-preloaded";

/**
 * Branded session preloader with spinning full-body Crumb mascot.
 * Respects `prefers-reduced-motion` and shows once per browser session so
 * repeat page transitions stay instant.
 */
export function SitePreloader() {
  const langCtx = useOptionalLanguage();
  const isFa = langCtx ? langCtx.isFa : true;
  const dir = langCtx ? langCtx.dir : "rtl";

  const [phase, setPhase] = useState<"idle" | "showing" | "fading" | "done">("idle");

  useEffect(() => {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }
      if (window.sessionStorage.getItem(PRELOADER_SESSION_KEY) === "1") {
        return;
      }
      window.sessionStorage.setItem(PRELOADER_SESSION_KEY, "1");
    } catch {
      return;
    }

    const showTimer = window.setTimeout(() => setPhase("showing"), 0);
    const fadeTimer = window.setTimeout(() => setPhase("fading"), 720);
    const doneTimer = window.setTimeout(() => setPhase("done"), 1020);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase !== "showing" && phase !== "fading") {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={isFa ? "در حال آماده‌سازی بایت" : "Preparing BYTE"}
      dir={dir}
      className={cn(
        "no-print fixed inset-0 z-[100] flex items-center justify-center bg-cream/95 px-4 transition-opacity duration-300",
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <div className="w-full max-w-xs rounded-base border-2 border-border border-s-4 border-s-brand bg-surface px-7 py-7 text-center shadow-hard-lg">
        <div className="relative mx-auto flex size-28 items-center justify-center rounded-full border-2 border-border bg-cream shadow-hard-sm">
          <span
            aria-hidden
            className="byte-orbit-spin-el pointer-events-none absolute -inset-2 rounded-full border-2 border-dashed border-mustard"
          />
          <img
            src="/img/crumb-mascot-og.png"
            alt="Crumb"
            width={76}
            height={76}
            className="byte-crumb-spin-el size-20 object-contain motion-reduce:animate-none"
          />
        </div>

        <div className="mt-5 flex justify-center">
          <ByteBrandLogo className="text-2xl" />
        </div>

        <p className="mt-2 font-body text-xs font-semibold text-ink-soft">
          {isFa ? "در حال آماده‌سازی آشپزخانهٔ بایت…" : "Warming up the BYTE kitchen…"}
        </p>

        <div
          aria-hidden
          className="mx-auto mt-4 h-2 w-44 overflow-hidden rounded-full border border-border bg-surface-dim"
        >
          <div className="byte-loader-sweep-el h-full w-2/5 rounded-full bg-brand" />
        </div>
      </div>
    </div>
  );
}
