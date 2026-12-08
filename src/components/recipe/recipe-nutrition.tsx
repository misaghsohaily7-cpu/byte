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
      <div
        {...dataVertical(verticalColor)}
        dir={direction}
        className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-base border border-line bg-surface/85 px-3.5 py-2.5 text-start"
        aria-label={heading}
      >
        <span className="text-[11px] font-bold text-ink-soft">{heading}</span>
        <p className="text-xs leading-5 text-ink-soft">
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
  const hasFootnotes = partial || incompleteMacros.length > 0 || skipped.length > 0;

  return (
    <section
      {...dataVertical(verticalColor)}
      dir={direction}
      className="mt-3 min-w-0 rounded-base border border-line bg-surface/90 px-3.5 py-2.5 text-start"
      aria-label={heading}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink-soft">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--vertical-primary)]" />
            {heading}
          </h2>
          {perServing && (
            <p className="text-xs leading-5 text-ink-soft">
              {isFa
                ? <>هر سروینگ: <strong className="font-bold text-ink">{number(coverage.covered > 0 ? perServing.kcal : null)} کیلوکالری</strong><span aria-hidden> · </span>{number(perServing.proteinG)} گرم پروتئین</>
                : <>Per serving: <strong className="font-bold text-ink">{fmtKnown(coverage.covered > 0 ? perServing.kcal : null)} kcal</strong><span aria-hidden> · </span>{fmtKnown(perServing.proteinG)}g protein</>}
            </p>
          )}
        </div>

        <p className="text-[11px] text-ink-soft">
          <span>{isFa ? "کل دستور" : "Whole recipe"}</span>
          {": "}
          <strong className="font-bold text-ink">{number(coverage.covered > 0 ? nutrition.kcal : null)}</strong>{" "}
          <span>{isFa ? "کیلوکالری" : "kcal"}</span>
        </p>
      </div>

      <dl className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/70 pt-2 text-xs">
        {macroValues.map((item) => (
          <div key={item.key} className="inline-flex items-baseline gap-1">
            <dt className="text-[11px] text-ink-soft">{item.label}</dt>
            <dd className="font-semibold text-ink">
              <span>{item.value}</span>{" "}
              <span className="text-[10px] font-normal text-ink-soft">{item.unit}</span>
            </dd>
          </div>
        ))}
      </dl>

      {hasFootnotes && (
        <details className="mt-2 border-t border-line/60 pt-1.5 text-[11px] text-ink-soft">
          <summary className="cursor-pointer select-none font-medium text-ink-soft hover:text-ink">
            {isFa
              ? `جزئیات محاسبه (${number(coverage.covered)} از ${number(coverage.total)} ماده)`
              : `Calculation details (${coverage.covered}/${coverage.total} ingredients)`}
          </summary>
          <div className="mt-1.5 space-y-1 leading-5">
            {partial && (
              <p className="text-brand-deep">
                {isFa ? `محاسبه بر اساس اطلاعات ${number(coverage.covered)} از ${number(coverage.total)} ماده؛ مقادیر ممکن است ناقص باشند.` : `Based on ${coverage.covered}/${coverage.total} ingredients`}
              </p>
            )}

            {incompleteMacros.length > 0 && (
              <p className="text-brand-deep">
                {isFa ? "اطلاعات ناقص مواد مغذی: " : "Incomplete macro data: "}{incompleteMacros.map(([key, label]) =>
                  `${label} ${number(nutrition.macroCoverage[key].covered)}/${number(nutrition.macroCoverage[key].total)}`,
                ).join(" · ")}
              </p>
            )}

            {skipped.length > 0 && (
              <p className="break-words text-ink-soft/80">
                {isFa ? `تعداد موارد لحاظ‌نشده در محاسبه: ${number(skipped.length)}` : `excluded from the sum: ${skipped.join(", ")}`}
              </p>
            )}
          </div>
        </details>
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
    <section
      {...dataVertical(verticalColor)}
      dir={isFa ? "rtl" : "ltr"}
      aria-label={isFa ? "کالری روایت‌ها" : "Variation calories"}
      className="mt-3 min-w-0 rounded-base border border-line bg-surface/90 px-3.5 py-2.5 text-start"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink-soft">
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--vertical-primary)]" />
          {isFa ? "کالری روایت‌ها" : "Variation calories"}
        </h2>
        {label === null ? (
          <p className="text-xs leading-5 text-ink-soft">
            {isFa ? "اطلاعات کالری هر سروینگِ روایت‌ها هنوز کامل نیست." : "Per-serving calorie information is not yet complete for these variations."}
          </p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-ink-soft">
            <strong className="text-sm font-black text-ink">{label}</strong>
            <span>{isFa ? "کیلوکالری در هر سروینگ" : "kcal per serving"}</span>
          </p>
        )}
      </div>
      {summary.partial && label !== null && (
        <p className="mt-1.5 border-t border-line/60 pt-1.5 text-[11px] leading-5 text-ink-soft">
          {isFa
            ? `بر اساس روایت‌های در دسترس با اطلاعات کامل کالری و سروینگ: ${number(summary.coverage.covered)} از ${number(summary.coverage.total)} روایت.`
            : `Based on accessible variations with complete calorie and serving data: ${number(summary.coverage.covered)} of ${number(summary.coverage.total)} variations.`}
        </p>
      )}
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
