/**
 * recipe-nutrition.tsx — UI5 Health Nutrition & Calorie surfaces (presentational).
 *
 * NO hooks, no "use client": these render identically inside a Server
 * Component AND inside a client screen (both are server-rendered on the
 * first pass) — so visible Health nutrition numbers stay in SSR HTML for SEO,
 * print and no-JS. Pro-gated recipes never receive real nutrition numbers and
 * instead render <HealthCalorieLockedCard />.
 *
 * G1 — every partial/unknown case is disclosed in the copy; nothing is
 * rounded up to "complete" and no NULL datum is rendered as 0.
 */

import Link from "next/link";
import { Flame, LockKeyhole, Sparkles } from "lucide-react";
import type {
  RecipeCalorieSummary,
  RecipeFamilyCalorieSummary,
  RecipeNutrition,
} from "@/lib/recipe-nutrition";
import type { ColorToken } from "@/data/types";
import { dataVertical } from "@/lib/vertical-colors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const fmt = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
const fmtKnown = (n: number | null): string => (n === null ? "—" : fmt(n));
const FA_NUTRITION_FMT = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const EN_NUTRITION_FMT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** Detail-page card — Health Nutrition breakdown with macro bar, tiles, and honesty note. */
export function RecipeNutritionCard({
  nutrition,
  lang = "en",
  verticalColor = "leaf",
}: {
  nutrition: RecipeNutrition;
  lang?: "fa" | "en";
  verticalColor?: ColorToken;
}) {
  const isFa = lang === "fa";
  const direction = isFa ? "rtl" : "ltr";
  const formatter = isFa ? FA_NUTRITION_FMT : EN_NUTRITION_FMT;
  const number = (value: number | null) => (value === null ? "—" : formatter.format(value));
  const heading = isFa ? "اطلاعات تغذیه‌ای" : "Nutrition";
  const { coverage, perServing, skipped } = nutrition;
  const partial = coverage.covered < coverage.total;
  const macroLabels = [
    ["proteinG", isFa ? "پروتئین" : "protein"],
    ["carbsG", isFa ? "کربوهیدرات" : "carbohydrate"],
    ["fatG", isFa ? "چربی" : "fat"],
    ["fiberG", isFa ? "فیبر" : "fiber"],
  ] as const;
  const incompleteMacros = macroLabels.filter(
    ([key]) =>
      nutrition.macroCoverage[key].total > 0 &&
      nutrition.macroCoverage[key].covered < nutrition.macroCoverage[key].total,
  );
  const anyNutrition = Object.values(nutrition.macroCoverage).some((x) => x.covered > 0);

  /* D1 — ZERO coverage: no zeros, no red. A neutral "not yet filled" note. */
  if (!anyNutrition) {
    return (
      <div
        {...dataVertical(verticalColor)}
        dir={direction}
        className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-base border-2 border-border border-s-4 border-s-leaf bg-surface px-4 py-3 text-start shadow-hard-xs"
        aria-label={heading}
      >
        <span className="inline-flex items-center gap-2 text-xs font-bold text-ink">
          <span className="flex size-7 items-center justify-center rounded-base border border-leaf-deep/30 bg-leaf/15 text-leaf-deep">
            <Flame className="size-3.5" aria-hidden />
          </span>
          {heading}
        </span>
        <p className="text-xs leading-5 text-ink-soft">
          {isFa
            ? "اطلاعات تغذیه‌ای این دستور هنوز تکمیل نشده است."
            : "Nutrition information for this recipe is not yet available."}
        </p>
      </div>
    );
  }

  const macroValues = [
    {
      key: "protein",
      label: isFa ? "پروتئین" : "Protein",
      value: number(nutrition.proteinG),
      perServing: perServing ? number(perServing.proteinG) : null,
      unit: isFa ? "گرم" : "g",
      dotClass: "bg-leaf",
    },
    {
      key: "carbs",
      label: isFa ? "کربوهیدرات" : "Carbohydrates",
      value: number(nutrition.carbsG),
      perServing: perServing ? number(perServing.carbsG) : null,
      unit: isFa ? "گرم" : "g",
      dotClass: "bg-mustard",
    },
    {
      key: "fat",
      label: isFa ? "چربی" : "Fat",
      value: number(nutrition.fatG),
      perServing: perServing ? number(perServing.fatG) : null,
      unit: isFa ? "گرم" : "g",
      dotClass: "bg-brand",
    },
    ...(nutrition.fiberG !== null
      ? [
          {
            key: "fiber",
            label: isFa ? "فیبر" : "Fiber",
            value: number(nutrition.fiberG),
            perServing: perServing ? number(perServing.fiberG) : null,
            unit: isFa ? "گرم" : "g",
            dotClass: "bg-olive",
          },
        ]
      : []),
  ];

  const pKcal = Math.max(0, nutrition.proteinG ?? 0) * 4;
  const cKcal = Math.max(0, nutrition.carbsG ?? 0) * 4;
  const fKcal = Math.max(0, nutrition.fatG ?? 0) * 9;
  const macroEnergySum = pKcal + cKcal + fKcal;
  const pPct = macroEnergySum > 0 ? Math.round((pKcal / macroEnergySum) * 100) : 0;
  const cPct = macroEnergySum > 0 ? Math.round((cKcal / macroEnergySum) * 100) : 0;
  const fPct = macroEnergySum > 0 ? Math.max(0, 100 - pPct - cPct) : 0;
  const hasFootnotes = partial || incompleteMacros.length > 0 || skipped.length > 0;

  return (
    <section
      {...dataVertical(verticalColor)}
      dir={direction}
      className="mt-4 min-w-0 rounded-base border-2 border-border border-s-4 border-s-leaf bg-surface p-4 text-start shadow-hard-sm"
      aria-label={heading}
    >
      {/* Header + Calorie Hero */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-base border border-leaf-deep/30 bg-leaf/15 text-leaf-deep">
            <Flame className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-extrabold text-ink">{heading}</h2>
            {perServing && (
              <p className="mt-0.5 text-xs leading-5 text-ink-soft">
                {isFa ? (
                  <>
                    هر پرس:{" "}
                    <strong className="font-extrabold text-ink">
                      {number(coverage.covered > 0 ? perServing.kcal : null)} کیلوکالری
                    </strong>
                    <span aria-hidden> · </span>
                    {number(perServing.proteinG)} گرم پروتئین
                  </>
                ) : (
                  <>
                    Per serving:{" "}
                    <strong className="font-extrabold text-ink">
                      {fmtKnown(coverage.covered > 0 ? perServing.kcal : null)} kcal
                    </strong>
                    <span aria-hidden> · </span>
                    {fmtKnown(perServing.proteinG)}g protein
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="inline-flex items-baseline gap-1.5 rounded-base border border-line bg-cream px-3 py-1.5 text-xs">
          <span className="text-[11px] font-medium text-ink-soft">
            {isFa ? "کل دستور" : "Whole recipe"}:
          </span>
          <strong className="font-display text-base font-black text-ink">
            {number(coverage.covered > 0 ? nutrition.kcal : null)}
          </strong>
          <span className="text-[11px] font-semibold text-ink-soft">
            {isFa ? "کیلوکالری" : "kcal"}
          </span>
        </div>
      </div>

      {/* Macro energy proportion bar */}
      {macroEnergySum > 0 && (
        <div className="mt-3 space-y-1.5">
          <div
            aria-hidden
            className="flex h-2 w-full overflow-hidden rounded-full bg-surface-dim p-0.5 gap-0.5"
          >
            {pPct > 0 && (
              <span
                className="h-full rounded-full bg-leaf"
                style={{ width: `${pPct}%` }}
              />
            )}
            {cPct > 0 && (
              <span
                className="h-full rounded-full bg-mustard"
                style={{ width: `${cPct}%` }}
              />
            )}
            {fPct > 0 && (
              <span
                className="h-full rounded-full bg-brand"
                style={{ width: `${fPct}%` }}
              />
            )}
          </div>
        </div>
      )}

      {/* 4 Macro Stat Tiles */}
      <dl
        className={`mt-3 grid grid-cols-2 gap-2 ${macroValues.length >= 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}
      >
        {macroValues.map((item) => (
          <div
            key={item.key}
            className="flex flex-col justify-between gap-1 rounded-base border border-line bg-cream px-3 py-2"
          >
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-soft">
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${item.dotClass}`} />
              <span>{item.label}</span>
            </dt>
            <dd className="flex items-baseline justify-between gap-1">
              <span className="font-display text-sm font-black text-ink">
                {item.value}{" "}
                <span className="text-[10px] font-medium text-ink-soft">{item.unit}</span>
              </span>
              {item.perServing && (
                <span className="text-[10px] font-medium text-ink-soft">
                  {isFa ? `پرس: ${item.perServing}` : `/${item.perServing}`}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {hasFootnotes && (
        <details className="mt-3 border-t border-line/70 pt-2 text-[11px] text-ink-soft">
          <summary className="cursor-pointer select-none font-semibold text-ink-soft hover:text-ink">
            {isFa
              ? `جزئیات محاسبه (${number(coverage.covered)} از ${number(coverage.total)} ماده)`
              : `Calculation details (${coverage.covered}/${coverage.total} ingredients)`}
          </summary>
          <div className="mt-1.5 space-y-1 leading-5">
            {partial && (
              <p className="text-brand-deep">
                {isFa
                  ? `محاسبه بر اساس اطلاعات ${number(coverage.covered)} از ${number(coverage.total)} ماده؛ مقادیر ممکن است ناقص باشند.`
                  : `Based on ${coverage.covered}/${coverage.total} ingredients`}
              </p>
            )}

            {incompleteMacros.length > 0 && (
              <p className="text-brand-deep">
                {isFa ? "اطلاعات ناقص مواد مغذی: " : "Incomplete macro data: "}
                {incompleteMacros
                  .map(
                    ([key, label]) =>
                      `${label} ${number(nutrition.macroCoverage[key].covered)}/${number(nutrition.macroCoverage[key].total)}`,
                  )
                  .join(" · ")}
              </p>
            )}

            {skipped.length > 0 && (
              <p className="break-words text-ink-soft/85">
                {isFa
                  ? `تعداد موارد لحاظ‌نشده در محاسبه: ${number(skipped.length)}`
                  : `excluded from the sum: ${skipped.join(", ")}`}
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

/** Family overview card for Health recipes. */
export function FamilyNutritionCard({
  summary,
  lang = "en",
  verticalColor = "leaf",
}: {
  summary: RecipeFamilyCalorieSummary;
  lang?: "fa" | "en";
  verticalColor?: ColorToken;
}) {
  const isFa = lang === "fa";
  const label = familyCalorieLabel(summary, lang);
  const number = (value: number) => value.toLocaleString(isFa ? "fa-IR" : "en-US");
  return (
    <section
      {...dataVertical(verticalColor)}
      dir={isFa ? "rtl" : "ltr"}
      aria-label={isFa ? "کالری نسخه‌ها" : "Variation calories"}
      className="mt-4 min-w-0 rounded-base border-2 border-border border-s-4 border-s-leaf bg-surface px-4 py-3.5 text-start shadow-hard-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-base border border-leaf-deep/30 bg-leaf/15 text-leaf-deep">
            <Flame className="size-4" aria-hidden />
          </span>
          <h2 className="font-display text-xs font-extrabold text-ink">
            {isFa ? "کالری نسخه‌ها" : "Variation calories"}
          </h2>
        </div>

        {label === null ? (
          <p className="text-xs leading-5 text-ink-soft">
            {isFa
              ? "اطلاعات کالری هر پرسِ نسخه‌ها هنوز کامل نیست."
              : "Per-serving calorie information is not yet complete for these variations."}
          </p>
        ) : (
          <p className="inline-flex flex-wrap items-baseline gap-x-1.5 rounded-base border border-line bg-cream px-3 py-1 text-xs text-ink-soft">
            <strong className="font-display text-sm font-black text-ink">{label}</strong>
            <span>{isFa ? "کیلوکالری در هر پرس" : "kcal per serving"}</span>
          </p>
        )}
      </div>
      {summary.partial && label !== null && (
        <p className="mt-2.5 border-t border-line/70 pt-2 text-[11px] leading-5 text-ink-soft">
          {isFa
            ? `بر اساس نسخه‌های در دسترس با اطلاعات کامل کالری و تعداد پرس: ${number(summary.coverage.covered)} از ${number(summary.coverage.total)} نسخه.`
            : `Based on accessible variations with complete calorie and serving data: ${number(summary.coverage.covered)} of ${number(summary.coverage.total)} variations.`}
        </p>
      )}
    </section>
  );
}

/** Pro-gated lock card for Health recipes — zero calorie numbers rendered. */
export function HealthCalorieLockedCard({
  lang = "fa",
  compact = false,
}: {
  lang?: "fa" | "en";
  compact?: boolean;
}) {
  const isFa = lang === "fa";
  const placeholders = [
    isFa ? "کالری / پرس" : "kcal / serving",
    isFa ? "پروتئین" : "Protein",
    isFa ? "کربوهیدرات" : "Carbs",
    isFa ? "چربی" : "Fat",
  ];

  return (
    <section
      dir={isFa ? "rtl" : "ltr"}
      aria-label={isFa ? "کالری‌شماری ویژه اعضای پرو" : "Calorie counter for BYTE Pro"}
      className="mt-4 min-w-0 rounded-base border-2 border-border border-s-4 border-s-leaf bg-surface p-4 text-start shadow-hard-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-base border border-border bg-mustard text-ink-on-accent shadow-hard-xs">
            <LockKeyhole className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-extrabold text-ink">
                {isFa ? "کالری‌شماری و ارزش غذایی دقیق" : "Calorie & Macro Breakdown"}
              </h2>
              <Badge variant="mustard" size="xs" className="gap-1 font-body text-[10px] font-bold">
                <Sparkles className="size-3" aria-hidden />
                {isFa ? "ویژه اعضای پرو" : "BYTE PRO"}
              </Badge>
            </div>
            <p className="text-xs leading-6 text-ink-soft">
              {isFa
                ? "مشاهدهٔ کالری هر پرس و جدول پروتئین، کربوهیدرات، چربی و فیبر برای این دستور ویژهٔ اعضای پرو بایت است."
                : "Per-serving calories and full macro breakdown (protein, carbs, fat, fiber) for this recipe are unlocked with BYTE Pro."}
            </p>
          </div>
        </div>

        <Button
          asChild
          variant="mustard"
          size="sm"
          className="h-9 shrink-0 font-body text-xs font-bold normal-case tracking-normal"
        >
          <Link href="/club?from=nutrition">
            <Flame className="size-3.5 shrink-0" aria-hidden />
            <span>{isFa ? "باز کردن با عضویت پرو" : "Unlock with BYTE Pro"}</span>
          </Link>
        </Button>
      </div>

      {!compact && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-hidden>
          {placeholders.map((label) => (
            <div
              key={label}
              className="flex items-center justify-between gap-1 rounded-base border border-dashed border-line bg-cream px-3 py-2 text-[11px]"
            >
              <span className="font-semibold text-ink-soft">{label}</span>
              <span className="font-mono font-bold text-ink-soft">—</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Family list badge always compares per-serving calories, never batch totals. */
export function KcalBadge({
  summary,
  verticalColor = "leaf",
  lang = "en",
}: {
  summary: RecipeFamilyCalorieSummary;
  verticalColor?: ColorToken;
  lang?: "fa" | "en";
}) {
  const range = familyCalorieLabel(summary, lang);
  if (range === null) return null;
  const isFa = lang === "fa";
  const label = `${range} ${isFa ? "کیلوکالری / پرس" : "kcal / serving"}${summary.partial ? "*" : ""}`;
  return (
    <Badge
      variant="vertical"
      dir={isFa ? "rtl" : "ltr"}
      {...dataVertical(verticalColor)}
      className="gap-1"
      title={
        isFa
          ? `بر اساس ${summary.coverage.covered.toLocaleString("fa-IR")} از ${summary.coverage.total.toLocaleString("fa-IR")} نسخه دارای اطلاعات کامل کالری و تعداد پرس`
          : `Based on ${summary.coverage.covered}/${summary.coverage.total} variations with complete calorie and serving data`
      }
    >
      <Flame className="size-3 shrink-0" aria-hidden />
      <span>{label}</span>
    </Badge>
  );
}

export function VariationCalorieBadge({
  summary,
  lang,
  verticalColor = "leaf",
}: {
  summary: RecipeCalorieSummary;
  lang: "fa" | "en";
  verticalColor?: ColorToken;
}) {
  const isFa = lang === "fa";
  const label =
    summary.partial || summary.perServingKcal === null
      ? isFa
        ? "اطلاعات کالری هر پرس کامل نیست"
        : "Per-serving calorie data incomplete"
      : `${summary.perServingKcal.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} ${isFa ? "کیلوکالری در هر پرس" : "kcal per serving"}`;
  return (
    <Badge
      variant="vertical"
      dir={isFa ? "rtl" : "ltr"}
      {...dataVertical(verticalColor)}
      className="mt-3 gap-1 whitespace-normal leading-6"
    >
      <Flame className="size-3 shrink-0" aria-hidden />
      <span>{label}</span>
    </Badge>
  );
}
