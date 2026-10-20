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
export function RecipeNutritionCard({ nutrition }: { nutrition: RecipeNutrition }) {
  const { coverage, perServing, skipped } = nutrition;
  const partial = coverage.covered < coverage.total;
  const macroLabels = [
    ["proteinG", "protein"],
    ["carbsG", "carbohydrate"],
    ["fatG", "fat"],
    ["fiberG", "fiber"],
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
      <div className="mt-5 border-2 border-line bg-surface-dim p-3" aria-label="Nutrition">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
          NUTRITION <span dir="rtl">تغذیه</span>
        </p>
        <p dir="rtl" className="mt-2 text-sm leading-6 text-ink-soft">
          اطلاعات تغذیه‌ای این دستور هنوز تکمیل نشده است.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-5 surface-raised-sm p-3" aria-label="Nutrition">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
        NUTRITION · <span dir="rtl">تغذیه</span>
      </p>

      <p dir="ltr" className="mt-2 font-mono text-sm font-bold text-ink">
        {fmtKnown(coverage.covered > 0 ? nutrition.kcal : null)} kcal · {fmtKnown(nutrition.proteinG)}g protein ·{" "}
        {fmtKnown(nutrition.carbsG)}g carbs · {fmtKnown(nutrition.fatG)}g fat
      </p>

      {perServing && (
        <p dir="ltr" className="mt-1 font-mono text-[11px] text-ink-soft">
          {fmtKnown(coverage.covered > 0 ? perServing.kcal : null)} kcal / serving · per serving {fmtKnown(perServing.proteinG)}g
          protein
        </p>
      )}

      {partial && (
        <p className="mt-2 font-mono text-[10px] leading-5 text-brand-deep">
          Based on {coverage.covered}/{coverage.total} ingredients ·{" "}
          <span dir="rtl">
            بر اساس {coverage.covered} از {coverage.total} ماده
          </span>
        </p>
      )}

      {incompleteMacros.length > 0 && (
        <p className="mt-1 font-mono text-[10px] leading-5 text-brand-deep">
          Incomplete macro data: {incompleteMacros.map(([key, label]) =>
            `${label} ${nutrition.macroCoverage[key].covered}/${nutrition.macroCoverage[key].total}`,
          ).join(" · ")}
        </p>
      )}

      {skipped.length > 0 && (
        <p dir="ltr" className="mt-1 font-mono text-[9px] leading-5 text-ink-soft/80">
          excluded from the sum: {skipped.join(", ")}
        </p>
      )}
    </div>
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
