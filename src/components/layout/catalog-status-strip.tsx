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
      className="border-b border-line/70 bg-cream text-ink-soft"
    >
      <div className="mx-auto flex w-full max-w-6xl 2xl:max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-[11px] font-medium sm:px-6">
        <span aria-hidden className="inline-block size-2 rounded-full bg-[var(--vertical-primary)]" />
        <span dir={isFa ? "rtl" : "ltr"} className="font-bold text-ink">
          <bdi dir="ltr">{formattedCount}</bdi> {isFa ? copy.countFa : copy.countEn}
        </span>
        <span aria-hidden className="text-line">·</span>
        <span className="inline-flex flex-wrap items-center gap-x-1.5" dir={isFa ? "rtl" : "ltr"}>
          {isFa ? "آخرین به‌روزرسانی" : "Updated"}
          <time dateTime={validDate?.toISOString()} dir="ltr" className="font-semibold text-ink">{formattedDate}</time>
        </span>
        <span dir="ltr" className="ms-auto hidden font-mono text-[10px] font-bold tracking-wider text-ink-soft/70 sm:inline">
          {copy.system}
        </span>
      </div>
    </section>
  );
}
