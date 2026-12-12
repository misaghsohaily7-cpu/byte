"use client";

import { useLanguage } from "@/context/language-context";

export type CatalogKind = "recipes" | "articles" | "products";

const COPY: Record<CatalogKind, {
  countFa: string;
  countEn: string;
  ariaFa: string;
  ariaEn: string;
}> = {
  recipes: {
    countFa: "دستور",
    countEn: "RECIPES",
    ariaFa: "اطلاعات زندهٔ دستورها",
    ariaEn: "Live recipe catalog data",
  },
  articles: {
    countFa: "مقاله",
    countEn: "ARTICLES",
    ariaFa: "اطلاعات زندهٔ مقاله‌ها",
    ariaEn: "Live article catalog data",
  },
  products: {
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
    minimumIntegerDigits: 1,
  }).format(count);

  return (
    <section
      aria-label={isFa ? copy.ariaFa : copy.ariaEn}
      className="border-b border-line bg-surface text-ink-soft"
    >
      <div className="mx-auto flex w-full max-w-6xl 2xl:max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm sm:px-6">
        <span dir={isFa ? "rtl" : "ltr"}>
          <bdi dir="ltr">{formattedCount}</bdi> {isFa ? copy.countFa : copy.countEn}
        </span>
        <span aria-hidden className="text-ink-soft">·</span>
        <span className="inline-flex flex-wrap items-center gap-x-1.5" dir={isFa ? "rtl" : "ltr"}>
          {isFa ? "آخرین به‌روزرسانی" : "Updated"}
          <time dateTime={validDate?.toISOString()} dir="ltr" className="text-ink">{formattedDate}</time>
        </span>
      </div>
    </section>
  );
}
