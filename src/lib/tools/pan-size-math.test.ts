import { describe, expect, it } from "vitest";
import { calculatePanComparison, calculatePanSizeFactor, panBaseArea } from "./pan-size-math";

describe("pan size comparison", () => {
  it("compares circular pans by base area", () => {
    const factor = calculatePanSizeFactor("round", { key: "23", widthCm: 23 }, { key: "25", widthCm: 25 });
    expect(factor).toBeCloseTo((25 * 25) / (23 * 23), 6);
  });

  it("supports different shapes by area while noting equal-depth assumption in the UI", () => {
    const result = calculatePanComparison(
      { shape: "round", widthCm: 20 },
      { shape: "rectangular", widthCm: 20, lengthCm: 30 },
    );
    expect(result?.fromArea).toBeCloseTo(Math.PI * 100, 6);
    expect(result?.toArea).toBe(600);
  });

  it("never treats a missing rectangular length as a square", () => {
    expect(panBaseArea("rectangular", { widthCm: 20 })).toBeNaN();
    expect(calculatePanComparison({ shape: "rectangular", widthCm: 20 }, { shape: "square", widthCm: 20 })).toBeNull();
  });

  it("rejects non-positive and excessive dimensions", () => {
    expect(calculatePanComparison({ shape: "round", widthCm: 0 }, { shape: "square", widthCm: 20 })).toBeNull();
    expect(calculatePanComparison({ shape: "round", widthCm: 201 }, { shape: "square", widthCm: 20 })).toBeNull();
  });
});
