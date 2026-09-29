/**
 * measure-mode-sync.ts — UNIFIED QUANTITY MODEL vertical-switch rule
 * (Rail F2, extracted so the confirmation contract is unit-testable).
 *
 * When the recipe changes world, each variation re-applies its default
 * measure mode: variations WITHOUT formula rows follow silently; rows
 * WITH formula rows whose mode differs need a CONFIRM (rows are always
 * preserved — the mode is an interpretation, never a destroy). The dialog
 * decision is: confirm needed iff ≥1 rows-bearing variation deviates.
 */
export interface ModeAwareVariation {
  formula: readonly unknown[];
  measureMode: string;
}

export type ModeSyncDecision =
  | { kind: "silent"; varied: boolean } // nothing rows-bearing → just follow
  | { kind: "confirm"; filled: number; def: string };

export function syncMeasureModes(
  variations: readonly ModeAwareVariation[],
  def: string,
): ModeSyncDecision {
  const filled = variations.filter(
    (v) => v.formula.length > 0 && v.measureMode !== def,
  );
  if (filled.length > 0) {
    return { kind: "confirm", filled: filled.length, def };
  }
  return { kind: "silent", varied: variations.length > 0 };
}

/** rows-bearing keeper predicate shared by the dialog (rows preserved on NO) */
export function modeSwitchApply(v: ModeAwareVariation, def: string): boolean {
  return v.formula.length > 0 && v.measureMode !== def;
}
