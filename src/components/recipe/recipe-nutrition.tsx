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

import type { RecipeCalorieSummary, RecipeFamilyCalorieSummary, RecipeNutrition } from "@/lib/recipe-nutrition";
import type { ColorToken } from "@/data/types";
import { dataVertical } from "@/lib/vertical-colors";
import { Badge } from "@/components/ui/badge";

const fmt = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
const fmtKnown = (n: number | null): string => n === null ? "—" : fmt(n);
const FA_NUTRITION_FMT = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const EN_NUTRITION_FMT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** Detail-page card — total macros, per-serving line, and the honesty note. */
export function RecipeNutritionCard({ nutrition, lang = "en", verticalColor = "mustard" }: { nutrition: RecipeNutrition; lang?: "fa" | "en"; verticalColor?: ColorToken }) {
  const isFa = lang === "fa";
  const direction = isFa ? "rtl" : "ltr";
  const formatter = isFa ? FA_NUTRITION_FMT : EN_NUTRITION_FMT;
  const number = (value: number | null) => value === null ? "—" : formatter.format(value);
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
      <div {...dataVertical(verticalColor)} dir={direction} className="mt-5 overflow-hidden rounded-base border-2 border-[var(--vertical-primary)] bg-[color-mix(in_srgb,var(--vertical-primary)_12%,var(--color-surface))] p-3 text-start shadow-hard-sm" aria-label={heading}>
        <p className="-mx-3 -mt-3 mb-3 border-b-2 border-border bg-[var(--vertical-primary)] px-3 py-2 text-xs font-bold text-[var(--vertical-text)]">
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
    <section {...dataVertical(verticalColor)} dir={direction} className="mt-5 min-w-0 overflow-hidden rounded-base border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-secondary-background p-4 text-start shadow-shadow sm:p-5" aria-label={heading}>
      <header className="-mx-4 -mt-4 flex items-center gap-2 border-b-2 border-border bg-[var(--vertical-primary)] px-4 pt-4 pb-3 text-[var(--vertical-text)] sm:-mx-5 sm:-mt-5 sm:px-5 sm:pt-5">
        <span aria-hidden className="size-2 shrink-0 border border-[var(--vertical-text)] bg-[var(--vertical-text)]" />
        <h2 className="text-sm font-bold text-[var(--vertical-text)]">{heading}</h2>
      </header>

      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(10rem,0.8fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col justify-center rounded-base border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-[var(--vertical-muted)] p-3 text-[var(--color-vertical-muted-text)] shadow-hard-sm sm:p-4">
          <p className="text-xs font-semibold opacity-85">{isFa ? "کل دستور" : "Whole recipe"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-xl font-black leading-8 sm:text-2xl">
            <span>{number(coverage.covered > 0 ? nutrition.kcal : null)}</span>
            <span className="text-sm font-bold">{isFa ? "کیلوکالری" : "kcal"}</span>
          </p>
        </div>

        <dl className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {macroValues.map((item) => (
            <div key={item.key} className="min-w-0 rounded-base border-2 border-[var(--vertical-primary)] border-t-4 border-t-ink bg-[color-mix(in_srgb,var(--vertical-primary)_9%,var(--color-surface))] p-3">
              <dt className="truncate text-xs font-semibold text-ink-soft">{item.label}</dt>
              <dd className="mt-1 flex flex-wrap items-baseline gap-x-1 text-base font-bold text-ink">
                <span>{item.value}</span><span className="text-xs font-medium text-ink-soft">{item.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {perServing && (
        <p className="mt-3 border-s-4 border-s-[var(--vertical-primary)] bg-[color-mix(in_srgb,var(--vertical-primary)_14%,var(--color-surface))] px-3 py-2 text-xs leading-6 text-ink-soft">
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

function familyCalorieLabel(summary: RecipeFamilyCalorieSummary, lang: "fa" | "en") {
  const formatter = lang === "fa" ? FA_NUTRITION_FMT : EN_NUTRITION_FMT;
  const number = (value: number) => formatter.format(value);
  if (summary.minPerServingKcal === null || summary.maxPerServingKcal === null) return null;
  return summary.minPerServingKcal === summary.maxPerServingKcal
    ? number(summary.minPerServingKcal)
    : lang === "fa"
      ? `${number(summary.minPerServingKcal)} تا ${number(summary.maxPerServingKcal)}`
      : `${number(summary.minPerServingKcal)}–${number(summary.maxPerServingKcal)}`;
}

/** Family overview: no batch totals or macros borrowed from one variation. */
export function FamilyNutritionCard({ summary, lang = "en", verticalColor = "mustard" }: { summary: RecipeFamilyCalorieSummary; lang?: "fa" | "en"; verticalColor?: ColorToken }) {
  const isFa = lang === "fa";
  const label = familyCalorieLabel(summary, lang);
  const number = (value: number) => value.toLocaleString(isFa ? "fa-IR" : "en-US");
  return (
    <section {...dataVertical(verticalColor)} dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "کالری روایت‌ها" : "Variation calories"} className="mt-5 min-w-0 overflow-hidden rounded-base border-2 border-border bg-secondary-background text-start shadow-shadow">
      <h2 className="border-b-2 border-border bg-[var(--vertical-primary)] px-4 py-3 text-sm font-bold text-[var(--vertical-text)]">
        {isFa ? "کالری روایت‌ها" : "Variation calories"}
      </h2>
      <div className="p-4 sm:p-5">
        {label === null ? (
          <p className="text-sm leading-7 text-ink-soft">{isFa ? "اطلاعات کالری هر سروینگِ روایت‌ها هنوز کامل نیست." : "Per-serving calorie information is not yet complete for these variations."}</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 leading-8">
            <strong className="text-2xl font-black text-ink">{label}</strong>
            <span className="text-sm font-semibold text-ink-soft">{isFa ? "کیلوکالری در هر سروینگ" : "kcal per serving"}</span>
          </p>
        )}
        {summary.partial && label !== null && (
          <p className="mt-2 text-xs leading-6 text-ink-soft">{isFa
            ? `بر اساس روایت‌های در دسترس با اطلاعات کامل کالری و سروینگ: ${number(summary.coverage.covered)} از ${number(summary.coverage.total)} روایت.`
            : `Based on accessible variations with complete calorie and serving data: ${number(summary.coverage.covered)} of ${number(summary.coverage.total)} variations.`}</p>
        )}
        <p className="mt-2 text-xs leading-6 text-ink-soft">{isFa ? "مقادیر دقیق مواد مغذی و اندازهٔ سروینگ را داخل هر روایت ببینید." : "See each variation for its serving size and full nutrition details."}</p>
      </div>
    </section>
  );
}

/** Family list badge always compares per-serving calories, never batch totals. */
export function KcalBadge({ summary, verticalColor = "leaf", lang = "en" }: { summary: RecipeFamilyCalorieSummary; verticalColor?: ColorToken; lang?: "fa" | "en" }) {
  const range = familyCalorieLabel(summary, lang);
  if (range === null) return null;
  const isFa = lang === "fa";
  const label = `${range} ${isFa ? "کیلوکالری / سروینگ" : "kcal / serving"}${summary.partial ? "*" : ""}`;
  return (
    <Badge
      variant="vertical"
      dir={isFa ? "rtl" : "ltr"}
      {...dataVertical(verticalColor)}
      className="gap-1"
      title={
        isFa
          ? `بر اساس ${summary.coverage.covered.toLocaleString("fa-IR")} از ${summary.coverage.total.toLocaleString("fa-IR")} روایت دارای اطلاعات کامل کالری و سروینگ`
          : `Based on ${summary.coverage.covered}/${summary.coverage.total} variations with complete calorie and serving data`
      }
    >
      {label}
    </Badge>
  );
}

export function VariationCalorieBadge({ summary, lang, verticalColor = "mustard" }: { summary: RecipeCalorieSummary; lang: "fa" | "en"; verticalColor?: ColorToken }) {
  const isFa = lang === "fa";
  const label = summary.partial || summary.perServingKcal === null
    ? (isFa ? "اطلاعات کالری هر سروینگ کامل نیست" : "Per-serving calorie data incomplete")
    : `${summary.perServingKcal.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} ${isFa ? "کیلوکالری در هر سروینگ" : "kcal per serving"}`;
  return <Badge variant="vertical" dir={isFa ? "rtl" : "ltr"} {...dataVertical(verticalColor)} className="mt-3 whitespace-normal leading-6">{label}</Badge>;
}
