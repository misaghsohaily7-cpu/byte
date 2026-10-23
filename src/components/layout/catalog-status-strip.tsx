"use client";

import { useLanguage } from "@/context/language-context";

export type CatalogKind = "recipes" | "articles" | "products";

const COPY: Record<CatalogKind, {
  system: string;
  countFa: string;
  countEn: string;
  ariaFa: string;
  ariaEn: string;
}> = {
  recipes: {
    system: "RECIPE.SYS v1.0",
    countFa: "دستور",
    countEn: "RECIPES",
    ariaFa: "اطلاعات زندهٔ دستورها",
    ariaEn: "Live recipe catalog data",
  },
  articles: {
    system: "LOG.SYS v1.0",
    countFa: "مقاله",
    countEn: "ARTICLES",
    ariaFa: "اطلاعات زندهٔ مقاله‌ها",
    ariaEn: "Live article catalog data",
  },
  products: {
    system: "PANTRY.SYS v1.0",
    countFa: "محصول",
    countEn: "PRODUCTS",
    ariaFa: "اطلاعات زندهٔ محصولات",
    ariaEn: "Live product catalog data",
  },
};

export function CatalogStatusStrip({
  kind,
  count,
  lastUpdated,
}: {
  kind: CatalogKind;
  count: number;
  lastUpdated: string | null;
}) {
  const { isFa } = useLanguage();
  const copy = COPY[kind];
  const date = lastUpdated ? new Date(lastUpdated) : null;
  const validDate = date && Number.isFinite(date.getTime()) ? date : null;
  const formattedDate = validDate
    ? new Intl.DateTimeFormat(isFa ? "fa-IR" : "en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Asia/Tehran",
      }).format(validDate)
    : "—";
  const formattedCount = new Intl.NumberFormat(isFa ? "fa-IR" : "en-US", {
    minimumIntegerDigits: 2,
  }).format(count);

  return (
    <section
      aria-label={isFa ? copy.ariaFa : copy.ariaEn}
      className="border-b-2 border-ink bg-ink text-cream/70"
    >
      <div className="mx-auto flex w-full max-w-6xl 2xl:max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest sm:px-6">
        <span dir="ltr" className="text-mustard">{copy.system}</span>
        <span aria-hidden className="text-cream/30">|</span>
        <span dir={isFa ? "rtl" : "ltr"}>
          <bdi dir="ltr">{formattedCount}</bdi> {isFa ? copy.countFa : copy.countEn}
        </span>
        <span aria-hidden className="text-cream/30">·</span>
        <span className="inline-flex flex-wrap items-center gap-x-1.5" dir={isFa ? "rtl" : "ltr"}>
          {isFa ? "آخرین به‌روزرسانی" : "LAST UPDATED"}
          <time dateTime={validDate?.toISOString()} dir="ltr" className="text-cream">{formattedDate}</time>
        </span>
        <span aria-hidden className="ms-auto inline-block h-3 w-2 animate-blink bg-mustard" />
      </div>
    </section>
  );
}
