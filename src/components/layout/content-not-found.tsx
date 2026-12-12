"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/context/language-context";
import { setLiveTabTitle } from "@/components/system/tab-title";

export interface ContentNotFoundProps {
  messageFa: string;
  messageEn: string;
  backHref: string;
  backLabelFa: string;
  backLabelEn: string;
  descriptionFa?: string;
  descriptionEn?: string;
  badgeFa?: string;
  badgeEn?: string;
  showBrowseRecipes?: boolean;
  embedded?: boolean;
}

const DEFAULT_DESCRIPTION_FA =
  "نشانی مورد نظر پیدا نشد یا ممکن است جابه‌جا شده باشد. می‌توانید در بایت جست‌وجو کنید یا به مسیر قبلی برگردید.";
const DEFAULT_DESCRIPTION_EN =
  "This page couldn’t be found or may have moved. Try searching BYTE or return to browse.";

/**
 * Shared unified 404 screen rendered by both the root / (site) not-found
 * boundaries and every per-entity not-found.tsx boundary across BYTE.
 */
export function ContentNotFound({
  messageFa,
  messageEn,
  backHref,
  backLabelFa,
  backLabelEn,
  descriptionFa = DEFAULT_DESCRIPTION_FA,
  descriptionEn = DEFAULT_DESCRIPTION_EN,
  badgeFa = "۴۰۴ · صفحه پیدا نشد",
  badgeEn = "404 · NOT FOUND",
  showBrowseRecipes = true,
  embedded = true,
}: ContentNotFoundProps) {
  const { isFa, dir } = useLanguage();
  const Tag = embedded ? "div" : "main";

  useEffect(() => {
    setLiveTabTitle({ fa: messageFa, en: messageEn });
    return () => setLiveTabTitle(null);
  }, [messageEn, messageFa]);

  return (
    <Tag
      className="flex min-h-[60vh] flex-1 items-center justify-center bg-cream px-4 py-14 sm:px-6 sm:py-20"
      dir={dir}
    >
      <section className="w-full max-w-xl rounded-base border-2 border-border border-s-4 border-s-brand bg-surface p-6 text-center shadow-hard-lg sm:p-10">
        <div className="flex justify-center">
          <PixelCrumb size={120} variant="awake" />
        </div>

        <Badge variant="mustard" className="mx-auto mt-5">
          {isFa ? badgeFa : badgeEn}
        </Badge>

        <h1 className="mt-4 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          {isFa ? messageFa : messageEn}
        </h1>

        <p className="mx-auto mt-3 max-w-[46ch] text-sm leading-7 text-ink-soft">
          {isFa ? descriptionFa : descriptionEn}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button asChild>
            <Link href={backHref}>{isFa ? backLabelFa : backLabelEn}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/search" className="inline-flex items-center gap-2">
              <Search className="size-4" aria-hidden />
              {isFa ? "جست‌وجو در بایت" : "Search BYTE"}
            </Link>
          </Button>
          {showBrowseRecipes && backHref !== "/recipes" && (
            <Button asChild variant="ghost">
              <Link href="/recipes">{isFa ? "دیدن دستورها" : "Browse recipes"}</Link>
            </Button>
          )}
        </div>
      </section>
    </Tag>
  );
}
