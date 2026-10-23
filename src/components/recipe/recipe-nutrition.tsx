/**
 * recipe-nutrition.tsx — UI5 public nutrition surfaces (presentational).
 *
 * NO hooks, no "use client": these render identically inside a Server
 * Component AND inside a client screen (both are server-rendered on the
 * first pass) — so the numbers are in the SSR HTML for SEO, print and
 * no-JS. The DATA always arrives as a prop computed by the repository
 * (src/lib/repositories/nutrition.ts).
 *
 * G1 — every partial/unknown case is disclosed in the copy; nothing is
 * rounded up to "complete" and no NULL datum is rendered as 0.
 */

import type { RecipeCalorieSummary, RecipeNutrition } from "@/lib/recipe-nutrition";
import { Badge } from "@/components/ui/badge";

const fmt = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
const fmtKnown = (n: number | null): string => n === null ? "—" : fmt(n);

/** Detail-page card — total macros, per-serving line, and the honesty note. */
export function RecipeNutritionCard({ nutrition, lang = "en" }: { nutrition: RecipeNutrition; lang?: "fa" | "en" }) {
  const isFa = lang === "fa";
  const direction = isFa ? "rtl" : "ltr";
  const number = (value: number | null) => value === null ? "—" : new Intl.NumberFormat(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 }).format(value);
  const heading = isFa ? "اطلاعات تغذیه‌ای" : "Nutrition";
  const { coverage, perServing, skipped } = nutrition;
  const partial = coverage.covered < coverage.total;
  const macroLabels = [
    ["proteinG", isFa ? "پروتئین" : "protein"],
    ["carbsG", isFa ? "کربوهیدرات" : "carbohydrate"],
    ["fatG", isFa ? "چربی" : "fat"],
    ["fiberG", isFa ? "فیبر" : "fiber"],
  ] as const;
  const incompleteMacros = macroLabels.filter(([key]) =>
    nutrition.macroCoverage[key].total > 0 &&
    nutrition.macroCoverage[key].covered < nutrition.macroCoverage[key].total,
  );
  const anyNutrition = Object.values(nutrition.macroCoverage).some((x) => x.covered > 0);

  /* D1 — ZERO coverage: no zeros, no red. A neutral "not yet filled" note
     (the honest zeros stay in ADMIN/editor views, not here). */
  if (!anyNutrition) {
    return (
      <div dir={direction} className="mt-5 border-2 border-line bg-surface-dim p-3 text-start" aria-label={heading}>
        <p className="text-xs font-bold text-ink-soft">
          {heading}
        </p>
        <p className="mt-2 text-sm leading-6 text-ink-soft">
          {isFa ? "اطلاعات تغذیه‌ای این دستور هنوز تکمیل نشده است." : "Nutrition information for this recipe is not yet available."}
        </p>
      </div>
    );
  }

  const macroValues = [
    { key: "protein", label: isFa ? "پروتئین" : "Protein", value: number(nutrition.proteinG), unit: isFa ? "گرم" : "g" },
    { key: "carbs", label: isFa ? "کربوهیدرات" : "Carbohydrates", value: number(nutrition.carbsG), unit: isFa ? "گرم" : "g" },
    { key: "fat", label: isFa ? "چربی" : "Fat", value: number(nutrition.fatG), unit: isFa ? "گرم" : "g" },
    ...(nutrition.fiberG !== null ? [{ key: "fiber", label: isFa ? "فیبر" : "Fiber", value: number(nutrition.fiberG), unit: isFa ? "گرم" : "g" }] : []),
  ];

  return (
    <section dir={direction} className="mt-5 min-w-0 border-2 border-ink bg-surface p-4 text-start shadow-hard-sm sm:p-5" aria-label={heading}>
      <header className="flex items-center gap-2 border-b-2 border-line pb-3">
        <span aria-hidden className="size-2 shrink-0 border border-ink bg-mustard" />
        <h2 className="text-sm font-bold text-ink">{heading}</h2>
      </header>

      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(10rem,0.8fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col justify-center border-2 border-line bg-surface-dim p-3 sm:p-4">
          <p className="text-xs font-semibold text-ink-soft">{isFa ? "کل دستور" : "Whole recipe"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-xl font-black leading-8 text-ink sm:text-2xl">
            <span>{number(coverage.covered > 0 ? nutrition.kcal : null)}</span>
            <span className="text-sm font-bold">{isFa ? "کیلوکالری" : "kcal"}</span>
          </p>
        </div>

        <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {macroValues.map((item) => (
            <div key={item.key} className="min-w-0 border border-line bg-surface p-3">
              <dt className="truncate text-xs font-semibold text-ink-soft">{item.label}</dt>
              <dd className="mt-1 flex flex-wrap items-baseline gap-x-1 text-base font-bold text-ink">
                <span>{item.value}</span><span className="text-xs font-medium text-ink-soft">{item.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {perServing && (
        <p className="mt-3 border-s-4 border-mustard bg-surface-dim px-3 py-2 text-xs leading-6 text-ink-soft">
          {isFa
            ? <>هر سروینگ: <strong className="text-ink">{number(coverage.covered > 0 ? perServing.kcal : null)} کیلوکالری</strong><span aria-hidden> · </span>{number(perServing.proteinG)} گرم پروتئین</>
            : <>Per serving: <strong className="text-ink">{fmtKnown(coverage.covered > 0 ? perServing.kcal : null)} kcal</strong><span aria-hidden> · </span>{fmtKnown(perServing.proteinG)}g protein</>}
        </p>
      )}

      {partial && (
        <p className="mt-2 text-xs leading-6 text-brand-deep">
          {isFa ? `محاسبه بر اساس اطلاعات ${number(coverage.covered)} از ${number(coverage.total)} ماده؛ مقادیر ممکن است ناقص باشند.` : `Based on ${coverage.covered}/${coverage.total} ingredients`}
        </p>
      )}

      {incompleteMacros.length > 0 && (
        <p className="mt-1 text-xs leading-6 text-brand-deep">
          {isFa ? "اطلاعات ناقص مواد مغذی: " : "Incomplete macro data: "}{incompleteMacros.map(([key, label]) =>
            `${label} ${number(nutrition.macroCoverage[key].covered)}/${number(nutrition.macroCoverage[key].total)}`,
          ).join(" · ")}
        </p>
      )}

      {skipped.length > 0 && (
        <p className="mt-1 break-words text-xs leading-6 text-ink-soft/80">
          {isFa ? `تعداد موارد لحاظ‌نشده در محاسبه: ${number(skipped.length)}` : `excluded from the sum: ${skipped.join(", ")}`}
        </p>
      )}
    </section>
  );
}

/**
 * List-card badge — "250 kcal · 30m"; a trailing "*" marks partial coverage
 * (the detail card carries the honest breakdown).
 */
export function KcalBadge({ summary }: { summary: RecipeCalorieSummary }) {
  const label = `${fmtKnown(summary.coverage.covered > 0 ? summary.kcal : null)} kcal${summary.partial ? "*" : ""}${
    summary.timeMin > 0 ? ` · ${summary.timeMin}m` : ""
  }`;
  return (
    <Badge
      variant="vertical"
      dir="ltr"
      data-vertical="leaf" /* Rail F4 — the badge consumes the vertical var palette */
      className="gap-1"
      title={
        summary.partial
          ? `partial: ${summary.coverage.covered}/${summary.coverage.total} ingredients have nutrition data`
          : `${summary.coverage.covered}/${summary.coverage.total} ingredients with nutrition data`
      }
    >
      {label}
    </Badge>
  );
}
