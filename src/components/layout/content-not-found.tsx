"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { useLanguage } from "@/context/language-context";
import { setLiveTabTitle } from "@/components/system/tab-title";

/**
 * ContentNotFound (R4c-1) — the DESIGNED not-found screen, now rendered by
 * per-route not-found.tsx boundaries so unknown slugs answer a REAL 404
 * status while keeping the shared retro look (CRUMB + return link).
 * Language-aware route boundary for public not-found states.
 */
export function ContentNotFound({
  messageFa,
  messageEn,
  backHref,
  backLabelFa,
  backLabelEn,
}: {
  messageFa: string;
  messageEn: string;
  backHref: string;
  backLabelFa: string;
  backLabelEn: string;
}) {
  const { isFa, dir } = useLanguage();
  useEffect(() => {
    setLiveTabTitle({ fa: messageFa, en: messageEn });
    return () => setLiveTabTitle(null);
  }, [messageEn, messageFa]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center" dir={dir}>
      <PixelCrumb size={120} />
      <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{isFa ? messageFa : messageEn}</h1>
      <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
        <Link href={backHref}>{isFa ? backLabelFa : backLabelEn}</Link>
      </RetroButton>
      <Link
        href="/search"
        className="mt-4 inline-flex min-h-11 items-center gap-2 px-3 font-mono text-xs font-bold text-brand-deep underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep"
      >
        <Search className="size-4" aria-hidden />
        {isFa ? "جست‌وجو در بایت" : "Search BYTE"}
      </Link>
    </div>
  );
}
