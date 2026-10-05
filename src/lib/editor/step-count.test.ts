/**
 * step-count.test.ts — Rail E3: pins the shrink-confirmation decision that
 * protects steps from silent truncation (grow/equal silent; shrink confirm
 * with the exact removed count; bounds clamped to the schema caps).
 */
import { describe, expect, it } from "vitest";

import { clampStepCount, planStepCount, STEP_COUNT_MAX } from "./step-count";

describe("Rail E3 — planStepCount", () => {
  it("growing applies silently with the added count", () => {
    expect(planStepCount(3, 5)).toEqual({ kind: "grow", target: 5, added: 2 });
  });

  it("an equal count is a noop", () => {
    expect(planStepCount(4, 4)).toEqual({ kind: "noop", target: 4 });
  });

  it("shrinking requires confirmation and reports the exact steps at risk", () => {
    expect(planStepCount(5, 3)).toEqual({ kind: "confirm", target: 3, removed: 2 });
  });

  it("shrinking to zero asks before deleting every step", () => {
    expect(planStepCount(5, 0)).toEqual({ kind: "confirm", target: 0, removed: 5 });
  });

  it("clamps the target to 0..60 BEFORE deciding (schema mirror)", () => {
    expect(planStepCount(5, 999)).toEqual({ kind: "grow", target: STEP_COUNT_MAX, added: STEP_COUNT_MAX - 5 });
    expect(planStepCount(5, -3)).toEqual({ kind: "confirm", target: 0, removed: 5 });
  });

  it("garbage input clamps to 0 (never NaN); the confirm dialog still guards the change", () => {
    expect(clampStepCount(Number.NaN)).toBe(0);
    // non-finite never silently GROWS to the max (that would add 60 steps);
    // it drops to the MIN, and any resulting shrink must pass the dialog.
    expect(clampStepCount(Number.POSITIVE_INFINITY)).toBe(0);
    expect(planStepCount(2, Number.NaN)).toEqual({ kind: "confirm", target: 0, removed: 2 });
  });

  it("rounds fractional counts (input field courtesy)", () => {
    expect(clampStepCount(3.6)).toBe(4);
    expect(clampStepCount(3.4)).toBe(3);
  });
});
