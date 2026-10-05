/**
 * formula-kcal.test.ts — Rail EER: the live builder kcal adapter. Proves the
 * adapter reproduces the SAME numbers as the public UI5 math (G2 no drift),
 * honours G1 (null ≠ 0) and stays performant on a full-size formula.
 */
import { describe, expect, it } from "vitest";

import { computeFormulaKcal, computeRecipeNutrition } from "./recipe-nutrition";

describe("Rail EER — computeFormulaKcal", () => {
  it("1. standard: 100 g flour @361 kcal/100g → 361 kcal", () => {
    const { kcal, coverage } = computeFormulaKcal({
      rows: [{ amount: 100, unit: "g", ingredient: { caloriesPer100g: 361 } }],
      measureMode: "standard",
    });
    expect(kcal).toBe(361);
    expect(coverage).toEqual({ covered: 1, total: 1 });
  });

  it("2. standard: 50 ml milk @61 kcal/100g, density 1.03 → 50×1.03×0.61 = 31.4 kcal", () => {
    const { kcal } = computeFormulaKcal({
      rows: [{ amount: 50, unit: "ml", ingredient: { caloriesPer100g: 61, densityGperMl: 1.03 } }],
      measureMode: "standard",
    });
    expect(kcal).toBe(31.4); // 31.415 → round1
  });

  it("3. bakers: percentages anchor to the batch total (500 g × 50% / 150 Σpct)", () => {
    // Σpct = 150 → flour row (100%) = 500 × 100/150 = 333.33 g → ×3.61
    const { kcal } = computeFormulaKcal({
      rows: [
        { amount: 100, unit: "g", ingredient: { caloriesPer100g: 361 } },
        { amount: 50, unit: "g", ingredient: { caloriesPer100g: 0 } }, // water: 0 kcal is honest data
      ],
      measureMode: "bakers",
      totalBatchG: 500,
    });
    expect(kcal).toBe(1203.3); // 361×3.3333 = 1203.33 → round1
  });

  it("4. ratio: parts × scaleGperPart (2 parts × 50 g/part @ 361/100g)", () => {
    const { kcal } = computeFormulaKcal({
      rows: [{ amount: 2, unit: "part", ingredient: { caloriesPer100g: 361 } }],
      measureMode: "ratio",
      scaleGperPart: 50,
    });
    expect(kcal).toBe(361); // 100 g × 3.61
  });

  it("5. a null-nutrition row is EXCLUDED from kcal but counted in coverage.total", () => {
    const { kcal, coverage } = computeFormulaKcal({
      rows: [
        { amount: 100, unit: "g", ingredient: { caloriesPer100g: 100 } },
        { amount: 50, unit: "g", ingredient: { caloriesPer100g: null } },
      ],
      measureMode: "standard",
    });
    expect(kcal).toBe(100);
    expect(coverage).toEqual({ covered: 1, total: 2 });
  });

  it("6. all rows null-nutrition → kcal null, never 0 (G1)", () => {
    const { kcal, coverage } = computeFormulaKcal({
      rows: [{ amount: 10, unit: "g", ingredient: { caloriesPer100g: null } }],
      measureMode: "standard",
    });
    expect(kcal).toBeNull();
    expect(coverage).toEqual({ covered: 0, total: 1 });
  });

  it("7. piece/pct units are skipped (no mass) and counted only in total", () => {
    const { kcal, coverage } = computeFormulaKcal({
      rows: [
        { amount: 2, unit: "piece", ingredient: { caloriesPer100g: 200 } },
        { amount: 1, unit: "pct", ingredient: { caloriesPer100g: 200 } },
      ],
      measureMode: "standard",
    });
    expect(kcal).toBeNull();
    expect(coverage).toEqual({ covered: 0, total: 2 });
  });

  it("8. empty formula → null with a 0/0 coverage", () => {
    expect(computeFormulaKcal({ rows: [], measureMode: "standard" })).toEqual({
      kcal: null,
      coverage: { covered: 0, total: 0 },
    });
  });

  it("G2 — the adapter matches computeRecipeNutrition kcal for the same formula", () => {
    const rows = [
      { ingredientId: "flour", amount: 100, unit: "g", ingredient: { caloriesPer100g: 361 } },
      { ingredientId: "milk", amount: 50, unit: "ml", ingredient: { caloriesPer100g: 61, densityGperMl: 1.03 } },
      { ingredientId: "salt", amount: 2, unit: "g", ingredient: { caloriesPer100g: null } },
    ];
    const facts = rows.map((r) => ({
      id: r.ingredientId,
      caloriesPer100g: r.ingredient.caloriesPer100g,
      proteinPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      fiberPer100g: null,
      densityGperMl: "densityGperMl" in r.ingredient ? r.ingredient.densityGperMl : null,
    }));
    const publicResult = computeRecipeNutrition({
      measureMode: "standard",
      servings: 4,
      targetPieces: 0,
      targetWeightPerPieceG: 0,
      rows: rows.map((r) => ({ ingredientId: r.ingredientId, amount: r.amount, unit: r.unit })),
      facts,
    });
    const builder = computeFormulaKcal({ rows, measureMode: "standard" });
    expect(builder.kcal).toBe(publicResult.kcal);
    expect(builder.coverage).toEqual(publicResult.coverage);
  });

  it("performance pin — a 10-row formula computes in < 5 ms", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({
      amount: 10 + i,
      unit: "g",
      ingredient: { caloriesPer100g: 100 + i },
    }));
    const t0 = performance.now();
    computeFormulaKcal({ rows, measureMode: "standard" });
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(5);
  });
});
