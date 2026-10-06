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

const fmt = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);

/** Detail-page card — total macros, per-serving line, and the honesty note. */
export function RecipeNutritionCard({ nutrition }: { nutrition: RecipeNutrition }) {
  const { coverage, perServing, skipped } = nutrition;
  const partial = coverage.covered < coverage.total;

  /* D1 — ZERO coverage: no zeros, no red. A neutral "not yet filled" note
     (the honest zeros stay in ADMIN/editor views, not here). */
  if (coverage.covered === 0) {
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
    <div className="mt-5 border-2 border-ink bg-surface p-3 shadow-hard-sm" aria-label="Nutrition">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
        NUTRITION · <span dir="rtl">تغذیه</span>
      </p>

      <p dir="ltr" className="mt-2 font-mono text-sm font-bold text-ink">
        {fmt(nutrition.kcal)} kcal · {fmt(nutrition.proteinG)}g protein ·{" "}
        {fmt(nutrition.carbsG)}g carbs · {fmt(nutrition.fatG)}g fat
      </p>

      {perServing && (
        <p dir="ltr" className="mt-1 font-mono text-[11px] text-ink-soft">
          {fmt(perServing.kcal)} kcal / serving · per serving {fmt(perServing.proteinG)}g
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
  const label = `${fmt(summary.kcal)} kcal${summary.partial ? "*" : ""}${
    summary.timeMin > 0 ? ` · ${summary.timeMin}m` : ""
  }`;
  return (
    <span
      dir="ltr"
      data-vertical="leaf" /* Rail F4 — the badge consumes the vertical var palette */
      className="inline-flex items-center gap-1 border-2 border-ink bg-[var(--vertical-primary)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--vertical-text)]"
      title={
        summary.partial
          ? `partial: ${summary.coverage.covered}/${summary.coverage.total} ingredients have nutrition data`
          : `${summary.coverage.covered}/${summary.coverage.total} ingredients with nutrition data`
      }
    >
      {label}
    </span>
  );
}
