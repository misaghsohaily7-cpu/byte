"use client";

/**
 * formula-kcal-chip.tsx — Rail EER: the LIVE calorie readout for the non-health
 * builders. Presentational + SSR-safe; fed by computeFormulaKcal (the same
 * math the public UI5 calorie card uses, so editor and reader agree).
 *
 * G1 honesty: no kcal data → "—" (never "0"); partial coverage is disclosed
 * as (covered/total) with a title explaining the gap.
 */
export function FormulaKcalChip({
  kcal,
  coverage,
  className,
}: {
  kcal: number | null;
  coverage: { covered: number; total: number };
  className?: string;
}) {
  if (kcal === null) {
    return (
      <span
        dir="ltr"
        data-number-locale="latin"
        title="No calorie data in this formula yet"
        className={
          "inline-flex items-center rounded-base border-2 border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-soft " +
          (className ?? "")
        }
      >
        kcal: —
      </span>
    );
  }
  const partial = coverage.covered < coverage.total;
  return (
    <span
      dir="ltr"
      data-number-locale="latin"
      title={
        partial
          ? `${coverage.covered} of ${coverage.total} rows have calorie data`
          : `${coverage.covered}/${coverage.total} rows with calorie data`
      }
      className={
        "inline-flex items-center gap-1 rounded-base border-2 border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-leaf-deep " +
        (className ?? "")
      }
    >
      {Math.round(kcal).toLocaleString("en-US")} kcal
      {partial && (
        <span className="text-ink-soft">
          ({coverage.covered}/{coverage.total})
        </span>
      )}
    </span>
  );
}
