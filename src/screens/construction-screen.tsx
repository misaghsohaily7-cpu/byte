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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { setLiveTabTitle } from "@/components/system/tab-title";

export function ConstructionScreen({ embedded = false }: { embedded?: boolean }) {
  const { t, isFa } = useLanguage();
  const c = UI.construction as Record<string, string>;
  const Tag = embedded ? "div" : "main";
  useEffect(() => {
    setLiveTabTitle({ fa: "صفحه پیدا نشد", en: "Page not found" });
    return () => setLiveTabTitle(null);
  }, []);

  return (
    <Tag className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-6 px-4 py-20 text-center sm:px-6">
      <PixelCrumb size={140} />
      <Badge
        variant="default"
        aria-hidden
        className="bg-ink px-2 py-1 font-pixel text-[9px] text-mustard"
      >
        {c.badge}
      </Badge>
      <h1 className="font-display text-3xl font-bold sm:text-5xl">{t(c, "title")}</h1>
      <p className="max-w-[55ch] leading-7 text-ink-soft">{t(c, "text")}</p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Button asChild>
          <Link href="/">{t(c, "back")}</Link>
        </Button>
        <Button asChild variant="ghost" className="text-sm">
          <Link href="/search">{isFa ? "جست‌وجو در بایت" : "Search BYTE"}</Link>
        </Button>
        <Button asChild variant="ghost" className="text-sm">
          <Link href="/recipes">{isFa ? "دیدن دستورها" : "Browse recipes"}</Link>
        </Button>
      </div>
    </Tag>
  );
}
