"use client";

/**
 * /404 — app/not-found.tsx body (R2 Batch D: the legacy catch-all is gone).
 * Construction screen + CRUMB: retro, honest, one key back home.
 */

import Link from "next/link";
import { useEffect } from "react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { setLiveTabTitle } from "@/components/system/tab-title";

export function ConstructionScreen() {
  const { t, isFa } = useLanguage();
  const c = UI.construction as Record<string, string>;
  useEffect(() => {
    setLiveTabTitle({ fa: "صفحه پیدا نشد", en: "Page not found" });
    return () => setLiveTabTitle(null);
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-6 px-4 py-20 text-center sm:px-6">
      <PixelCrumb size={140} />
      <span
        aria-hidden
        className="border-2 border-ink bg-ink px-2 py-1 font-pixel text-[9px] leading-none text-mustard"
      >
        {c.badge}
      </span>
      <h1 className="font-display text-3xl font-bold sm:text-5xl">{t(c, "title")}</h1>
      <p className="max-w-[55ch] leading-7 text-ink-soft">{t(c, "text")}</p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <RetroButton asChild tone="primary">
          <Link href="/">{t(c, "back")}</Link>
        </RetroButton>
        <RetroButton asChild tone="ghost" className="font-mono text-sm">
          <Link href="/search">{isFa ? "جست‌وجو در بایت" : "Search BYTE"}</Link>
        </RetroButton>
        <RetroButton asChild tone="ghost" className="font-mono text-sm">
          <Link href="/recipes">{isFa ? "دیدن دستورها" : "Browse recipes"}</Link>
        </RetroButton>
      </div>
    </main>
  );
}
