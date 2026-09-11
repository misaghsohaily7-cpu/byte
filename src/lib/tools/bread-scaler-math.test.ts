import { describe, expect, it } from "vitest";
import { calcScaled, type ScalerRecipe } from "./bread-scaler-math";

const baseRecipe: ScalerRecipe = {
  slug: "barbari-bread",
  titleFa: "نان بربری",
  titleEn: "Barbari Bread",
  variationNameFa: "سنتی",
  variationNameEn: "Traditional",
  rows: [
    { nameFa: "آرد", nameEn: "Flour", pct: 100, isFlour: true, isWater: false, unit: "g" },
    { nameFa: "آب", nameEn: "Water", pct: 60, isFlour: false, isWater: true, unit: "g" },
    { nameFa: "نمک", nameEn: "Salt", pct: 2.8, isFlour: false, isWater: false, unit: "g" },
    { nameFa: "مخمر", nameEn: "Yeast", pct: 0.3, isFlour: false, isWater: false, unit: "g" },
  ],
};

describe("calcScaled — normal scaling", () => {
  /* Σ pct = 163.1 → flour = 500 / 1.631 = 306.562… */
  const result = calcScaled(baseRecipe, 250, 2);

  it("targets the full 500 g and ±0.01 flour", () => {
    expect(result).not.toBeNull();
    expect(result!.totalG).toBe(500);
    expect(result!.rows.find((r) => r.isFlour)?.grams).toBeCloseTo(306.56, 2);
  });

  it("reports hydration from the water rows only", () => {
    expect(result!.hydration).toBe(60);
  });

  it("scales every row proportionally (water/flour = 0.6)", () => {
    const flour = result!.rows.find((r) => r.isFlour)!.grams;
    const water = result!.rows.find((r) => r.isWater)!.grams;
    expect((water / flour) * 100).toBeCloseTo(60, 6);
  });
});

describe("calcScaled — UX1 scale factor", () => {
  it("0.5 halves, 2 doubles, 3 triples, 1.75 stays exact (±0.001)", () => {
    const r05 = calcScaled(baseRecipe, 250, 2, 0.5);
    expect(r05!.totalG).toBeCloseTo(250, 6);
    expect(r05!.rows.find((r) => r.isFlour)!.grams).toBeCloseTo(153.28, 2); // 306.56 / 2

    const r2 = calcScaled(baseRecipe, 250, 2, 2);
    expect(r2!.totalG).toBeCloseTo(1000, 6);

    // the UX1 page check: 2 × 250 g at ×3 → total 1500, flour 919.7 (±0.1)
    const r3 = calcScaled(baseRecipe, 250, 2, 3);
    expect(r3!.totalG).toBeCloseTo(1500, 6);
    expect(r3!.rows.find((r) => r.isFlour)!.grams).toBeCloseTo(919.687, 1);

    const r175 = calcScaled(baseRecipe, 250, 2, 1.75);
    expect(r175!.totalG).toBeCloseTo(875, 6);
    expect(r175!.rows.find((r) => r.isFlour)!.grams).toBeCloseTo(536.481, 1);

    // hydration is factor-invariant; default equals factor 1
    expect(r175!.hydration).toBe(60);
    expect(calcScaled(baseRecipe, 250, 2)!.totalG).toBe(500);
  });
});

describe("calcScaled — null guards (unscalable recipes)", () => {
  it("no flour row → null", () => {
    const noFlour: ScalerRecipe = {
      ...baseRecipe,
      rows: baseRecipe.rows.filter((r) => !r.isFlour),
    };
    expect(calcScaled(noFlour, 250, 2)).toBeNull();
  });

  it("empty rows → null", () => {
    expect(calcScaled({ ...baseRecipe, rows: [] }, 250, 2)).toBeNull();
  });

  it("all-zero percentages → null", () => {
    const zeros: ScalerRecipe = {
      ...baseRecipe,
      rows: baseRecipe.rows.map((r) => ({ ...r, pct: 0 })),
    };
    expect(calcScaled(zeros, 250, 2)).toBeNull();
  });
});
