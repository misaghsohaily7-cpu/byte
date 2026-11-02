"use client";

import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { useLanguage } from "@/context/language-context";

/** Lightweight public-route fallback. The parent site layout still loads its content snapshot first. */
export default function SiteLoading() {
  const { isFa, dir } = useLanguage();
  return (
    <main
      aria-busy="true"
      aria-live="polite"
      className="flex min-h-[45vh] flex-1 flex-col items-center justify-center gap-4 bg-cream px-4 py-16 text-center"
      dir={dir}
    >
      <span className="grid size-20 place-items-center border-2 border-ink bg-surface shadow-hard-sm">
        <PixelCrumb size={54} />
      </span>
      <p role="status" className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-ink-soft">
        {isFa ? "در حال آماده‌سازی صفحه…" : "Preparing this page…"}
      </p>
    </main>
  );
}
