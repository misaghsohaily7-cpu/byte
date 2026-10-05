/**
 * step-count.ts — the pure shrink/grow decision for the STEPS wizard
 * (Rail E3). Extracted so the data-loss guard is testable without jsdom:
 * GROWING (or staying equal) applies silently; SHRINKING must pass through
 * a confirmation because steps beyond the target are destroyed.
 *
 * Caps mirror the API the wizard actually writes through — the recipe
 * PATCH stepSchema is 0..60 rows, text ≤ 4000 chars (content-json ROW_CAPS
 * equivalent for steps).
 */
export const STEP_TEXT_MAX = 4000;
export const STEP_COUNT_MAX = 60;
export const STEP_COUNT_MIN = 0;

export type StepCountPlan =
  | { kind: "noop"; target: number }
  | { kind: "grow"; target: number; added: number }
  | { kind: "confirm"; target: number; removed: number };

/** clamp to the schema bounds (rounded, Persian digits already converted upstream) */
export function clampStepCount(n: number): number {
  if (!Number.isFinite(n)) return STEP_COUNT_MIN;
  return Math.max(STEP_COUNT_MIN, Math.min(STEP_COUNT_MAX, Math.round(n)));
}

/**
 * Decide what a requested count means for the CURRENT steps array.
 * Shrinking returns `confirm` with the exact number of steps at risk —
 * the caller must open the AlertDialog before applying.
 */
export function planStepCount(currentLength: number, requested: number): StepCountPlan {
  const target = clampStepCount(requested);
  if (target === currentLength) return { kind: "noop", target };
  if (target > currentLength) return { kind: "grow", target, added: target - currentLength };
  return { kind: "confirm", target, removed: currentLength - target };
}
