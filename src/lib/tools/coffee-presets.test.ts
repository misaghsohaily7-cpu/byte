import { describe, expect, it } from "vitest";
import {
  BREW_METHODS,
  ratioControlRange,
  recommendedRatioTrackRange,
  snapRatioToStep,
} from "./coffee-presets";

describe("coffee ratio slider", () => {
  it("keeps the French press recommendation visible inside a wider adjustable range", () => {
    const method = BREW_METHODS.find((item) => item.key === "french_press")!;
    const control = ratioControlRange(method);

    expect(control).toEqual({ min: 1, max: 30, step: 0.5 });
    expect(method.ratioRange).toEqual([15, 16]);
    expect(control.min).toBeLessThan(method.ratioRange[0]);
    expect(control.max).toBeGreaterThan(method.ratioRange[1]);
  });

  it("uses finer magnetic steps for espresso and positions its recommendation", () => {
    const method = BREW_METHODS.find((item) => item.key === "espresso")!;
    const control = ratioControlRange(method);

    expect(control).toEqual({ min: 1, max: 4, step: 0.1 });
    const [start, end] = recommendedRatioTrackRange(method, control);
    expect(start).toBeCloseTo(100 / 3);
    expect(end).toBeCloseTo(50);
  });

  it("snaps slider values to the nearest step without floating-point tails", () => {
    expect(snapRatioToStep(15.74, 0.5)).toBe(15.5);
    expect(snapRatioToStep(15.76, 0.5)).toBe(16);
    expect(snapRatioToStep(2.34, 0.1)).toBe(2.3);
  });
});
