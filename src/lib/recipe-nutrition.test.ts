/**
 * recipe-nutrition.test.ts — UI5 calorie-algorithm contract.
 *
 * Pins the exact arithmetic from the task spec (grams → macros → totals →
 * per-serving), the G1 honesty rules (NULL data, non-mass units, partial
 * coverage), and a performance ceiling for the 250-ingredient registry.
 */
import { describe, expect, it } from "vitest";

import {
  computeRecipeNutrition,
  rowGrams,
  toCalorieSummary,
  summarizeFamilyNutrition,
  type NutritionFacts,
  type NutritionFormulaRow,
} from "./recipe-nutrition";

describe("family per-serving nutrition", () => {
  const variant = (slug: string, servings: number | null, calories: number | null = 200) => ({
    slug,
    nutrition: computeRecipeNutrition({
      measureMode: "standard",
      servings,
      targetPieces: 1,
      targetWeightPerPieceG: 100,
      rows: [{ ingredientId: "test", amount: 100, unit: "g" }],
      facts: [{ id: "test", caloriesPer100g: calories, proteinPer100g: null, carbsPer100g: null, fatPer100g: null, fiberPer100g: null }],
    }),
  });

  it("compares each variation's serving count, independently of its order", () => {
    const entries = [variant("one-serving", 1), variant("two-servings", 2)];
    const result = summarizeFamilyNutrition(entries);
    expect(result.summary).toEqual({ minPerServingKcal: 100, maxPerServingKcal: 200, partial: false, coverage: { covered: 2, total: 2 } });
    expect(summarizeFamilyNutrition([...entries].reverse()).summary).toEqual(result.summary);
    expect(result.variations["two-servings"].perServingKcal).toBe(100);
  });

  it("uses one value for a single variation and preserves real zero calories", () => {
    expect(summarizeFamilyNutrition([variant("water", 2, 0)]).summary).toMatchObject({ minPerServingKcal: 0, maxPerServingKcal: 0, partial: false });
  });

  it("excludes unknown calories and serving counts and discloses all omitted variants", () => {
    const result = summarizeFamilyNutrition([variant("known", 2), variant("unknown-calories", 2, null), variant("unknown-servings", null)], 4);
    expect(result.summary).toEqual({ minPerServingKcal: 100, maxPerServingKcal: 100, partial: true, coverage: { covered: 1, total: 4 } });
    expect(result.variations).not.toHaveProperty("locked-variation");
  });

  it("never treats a partially computed ingredient sum as a lower calorie recipe", () => {
    const partial = variant("partial", 2);
    partial.nutrition.coverage.total = 2;
    const result = summarizeFamilyNutrition([variant("known", 1), partial]);
    expect(result.summary).toMatchObject({ minPerServingKcal: 200, maxPerServingKcal: 200, partial: true });
  });

  it("keeps an unknown range null, rather than inventing zero", () => {
    expect(summarizeFamilyNutrition([]).summary).toMatchObject({ minPerServingKcal: null, maxPerServingKcal: null });
  });
});

/* ── fixtures ─────────────────────────────────────────────────────── */
const flour: NutritionFacts = {
  id: "bread-flour",
  nameEn: "Bread flour",
  caloriesPer100g: 361,
  proteinPer100g: 12,
  carbsPer100g: 72,
  fatPer100g: 1.5,
  fiberPer100g: 2.7,
  densityGperMl: null,
};
const water: NutritionFacts = {
  id: "water",
  nameEn: "Water",
  caloriesPer100g: 0,
  proteinPer100g: 0,
  carbsPer100g: 0,
  fatPer100g: 0,
  fiberPer100g: 0,
  densityGperMl: 1,
};
const milk: NutritionFacts = {
  id: "milk",
  nameEn: "Milk",
  caloriesPer100g: 61,
  proteinPer100g: 3.2,
  carbsPer100g: 4.8,
  fatPer100g: 3.3,
  fiberPer100g: 0,
  densityGperMl: 1.03,
};
const oliveOil: NutritionFacts = {
  id: "olive-oil",
  nameEn: "Olive oil",
  caloriesPer100g: 884,
  proteinPer100g: 0,
  carbsPer100g: 0,
  fatPer100g: 100,
  fiberPer100g: 0,
  densityGperMl: 0.918,
};
const unknownFacts: NutritionFacts = {
  id: "mystery",
  nameEn: "Mystery",
  caloriesPer100g: null,
  proteinPer100g: null,
  carbsPer100g: null,
  fatPer100g: null,
  fiberPer100g: null,
  densityGperMl: null,
};

const calc = (
  rows: NutritionFormulaRow[],
  facts: NutritionFacts[],
  over: Partial<Parameters<typeof computeRecipeNutrition>[0]> = {},
) =>
  computeRecipeNutrition({
    measureMode: "standard",
    servings: 1,
    targetPieces: 1,
    targetWeightPerPieceG: 0,
    rows,
    facts,
    ...over,
  });

/* ── the spec cases ───────────────────────────────────────────────── */

describe("UI5 — standard mode grams → kcal", () => {
  it("100 g flour (361 kcal) + 50 g water (0 kcal) → 361 kcal", () => {
    const r = calc(
      [
        { ingredientId: "bread-flour", amount: 100, unit: "g" },
        { ingredientId: "water", amount: 50, unit: "g" },
      ],
      [flour, water],
    );
    expect(r.kcal).toBe(361);
    expect(r.coverage).toEqual({ covered: 2, total: 2 });
    expect(r.skipped).toEqual([]);
  });

  it("100 g flour + 50 ml milk (61/100, density 1.03) → 361 + 50×1.03×0.61 = 392.4", () => {
    const r = calc(
      [
        { ingredientId: "bread-flour", amount: 100, unit: "g" },
        { ingredientId: "milk", amount: 50, unit: "ml" },
      ],
      [flour, milk],
    );
    expect(r.kcal).toBe(392.4); // 361 + 50×1.03×0.61 = 392.415 → rounds to 392.4
  });

  it("50 ml olive oil (884/100, density 0.918) → 405.8 kcal", () => {
    const r = calc([{ ingredientId: "olive-oil", amount: 50, unit: "ml" }], [oliveOil]);
    // 50 × 0.918 g × 8.84 kcal/g = 405.756 → 405.8
    expect(r.kcal).toBeCloseTo(405.8, 3);
    expect(r.fatG).toBe(45.9);
  });

  it("does not calculate volume nutrition without ingredient-specific density", () => {
    const r = calc([{ ingredientId: "milk", amount: 50, unit: "ml" }], [
      { ...milk, densityGperMl: null },
    ]);
    expect(r.kcal).toBe(0);
    expect(r.coverage).toEqual({ covered: 0, total: 1 });
    expect(r.skipped).toEqual(["milk (ml)"]);
  });
});

describe("UI5 — G1 honesty", () => {
  it("NULL-nutrition ingredient is skipped and reported as partial coverage", () => {
    const r = calc(
      [
        { ingredientId: "bread-flour", amount: 100, unit: "g" },
        { ingredientId: "mystery", amount: 100, unit: "g" },
      ],
      [flour, unknownFacts],
    );
    expect(r.kcal).toBe(361);
    expect(r.coverage).toEqual({ covered: 1, total: 2 });
    expect(r.skipped).toEqual(["mystery (no nutrition data)"]);
    expect(r.skipped.length).toBe(1);
    expect(r.proteinG).toBeNull();
    expect(r.macroCoverage.proteinG).toEqual({ covered: 1, total: 2 });
  });

  it("a piece row is skipped and disclosed (no mass meaning)", () => {
    const egg: NutritionFacts = { ...flour, id: "egg", nameEn: "Egg", caloriesPer100g: 143 };
    const r = calc(
      [
        { ingredientId: "bread-flour", amount: 100, unit: "g" },
        { ingredientId: "egg", amount: 2, unit: "piece" },
      ],
      [flour, egg],
    );
    expect(r.kcal).toBe(361);
    expect(r.coverage).toEqual({ covered: 1, total: 2 });
    expect(r.skipped).toEqual(["egg (piece)"]);
  });

  it("servings = 4 → perServing is the total ÷ 4", () => {
    const r = calc(
      [
        { ingredientId: "bread-flour", amount: 400, unit: "g" },
      ],
      [flour],
      { servings: 4 },
    );
    expect(r.kcal).toBe(1444);
    expect(r.perServing?.kcal).toBe(361);
    expect(r.perServing?.proteinG).toBe(12);
  });

  it("servings = 0 → perServing is null (unknown ≠ 1)", () => {
    const r = calc([{ ingredientId: "bread-flour", amount: 100, unit: "g" }], [flour], { servings: 0 });
    expect(r.perServing).toBeNull();
  });

  it("servings = null → perServing is null", () => {
    const r = calc([{ ingredientId: "bread-flour", amount: 100, unit: "g" }], [flour], { servings: null });
    expect(r.perServing).toBeNull();
  });

  it("keeps each incomplete macro unknown while preserving complete macro totals", () => {
    const partial: NutritionFacts = {
      ...flour,
      id: "partial-macro",
      carbsPer100g: null,
      fiberPer100g: null,
    };
    const r = calc([{ ingredientId: "partial-macro", amount: 100, unit: "g" }], [partial]);
    expect(r.kcal).toBe(361);
    expect(r.proteinG).toBe(12);
    expect(r.carbsG).toBeNull();
    expect(r.fiberG).toBeNull();
    expect(r.macroCoverage.carbsG).toEqual({ covered: 0, total: 1 });
  });
});

describe("UI5 — bakers mode anchors to the batch total", () => {
  it("percentages convert with grams = totalG × pct / Σpct", () => {
    // 2 pieces × 300 g = 600 g batch; flour 100% + water 60% (+ salt 2%)
    const r = computeRecipeNutrition({
      measureMode: "bakers",
      servings: 2,
      targetPieces: 2,
      targetWeightPerPieceG: 300,
      rows: [
        { ingredientId: "bread-flour", amount: 100, unit: "g" },
        { ingredientId: "water", amount: 60, unit: "g" },
      ],
      facts: [flour, water],
    });
    // flour = 600 × 100/160 = 375 g → 3.75 × 361 = 1353.75 → 1353.8
    expect(r.kcal).toBe(1353.8);
    expect(r.coverage).toEqual({ covered: 2, total: 2 });
  });

  it("an un-anchored bakers batch (no target weight) skips every row", () => {
    const r = computeRecipeNutrition({
      measureMode: "bakers",
      servings: 1,
      targetPieces: 0,
      targetWeightPerPieceG: 0,
      rows: [{ ingredientId: "bread-flour", amount: 100, unit: "g" }],
      facts: [flour],
    });
    expect(r.kcal).toBe(0);
    expect(r.coverage).toEqual({ covered: 0, total: 1 });
    expect(r.skipped).toEqual(["bread-flour (bakers %)"]);
  });
});

describe("UI5 — ratio mode uses the parts scale", () => {
  it("grams = parts × scaleGperPart (targetWeightPerPieceG)", () => {
    const coffee: NutritionFacts = {
      id: "espresso-bean",
      nameEn: "Espresso bean",
      caloriesPer100g: 400,
      proteinPer100g: 12,
      carbsPer100g: 50,
      fatPer100g: 15,
      fiberPer100g: 20,
      densityGperMl: null,
    };
    const r = computeRecipeNutrition({
      measureMode: "ratio",
      servings: 1,
      targetPieces: 1,
      targetWeightPerPieceG: 18, // grams per 1 part
      rows: [{ ingredientId: "espresso-bean", amount: 1, unit: "part" }],
      facts: [coffee],
    });
    // 1 part × 18 g = 18 g → 0.18 × 400 = 72 kcal
    expect(r.kcal).toBe(72);
    expect(r.coverage).toEqual({ covered: 1, total: 1 });
  });

  it("falls back to 100 g/part when no scale is set (never guessed otherwise)", () => {
    const coffee: NutritionFacts = { ...flour, id: "espresso-bean", caloriesPer100g: 400 };
    const r = computeRecipeNutrition({
      measureMode: "ratio",
      servings: 1,
      targetPieces: 1,
      targetWeightPerPieceG: 0,
      rows: [{ ingredientId: "espresso-bean", amount: 2, unit: "part" }],
      facts: [coffee],
    });
    // 2 parts × 100 g = 200 g → 2 × 400 = 800 kcal
    expect(r.kcal).toBe(800);
  });
});

describe("UI5 — rowGrams unit truth table", () => {
  it("mass units convert, volume converts, count/ratio do not", () => {
    expect(rowGrams({ ingredientId: "x", amount: 100, unit: "g" }, "standard", 0, 0, 100)).toBe(100);
    expect(rowGrams({ ingredientId: "x", amount: 1, unit: "kg" }, "standard", 0, 0, 100)).toBe(1000);
    // Tablespoons are volume. Convert to mass only when this ingredient has
    // measured density; a generic ingredient with no density stays unknown.
    expect(rowGrams({ ingredientId: "x", amount: 2, unit: "tbsp" }, "standard", 0, 0, 100)).toBeNull();
    expect(rowGrams({ ingredientId: "water", amount: 2, unit: "tbsp" }, "standard", 0, 0, 100, { densityGperMl: 1 })).toBe(30);
    expect(rowGrams({ ingredientId: "x", amount: 2, unit: "piece" }, "standard", 0, 0, 100)).toBeNull();
    expect(rowGrams({ ingredientId: "x", amount: 1, unit: "pct" }, "standard", 0, 0, 100)).toBeNull();
  });
});

describe("UI5 — summary + performance pins", () => {
  it("toCalorieSummary marks partial coverage and carries the time", () => {
    const partial = calc(
      [
        { ingredientId: "bread-flour", amount: 100, unit: "g" },
        { ingredientId: "mystery", amount: 100, unit: "g" },
      ],
      [flour, unknownFacts],
    );
    const s = toCalorieSummary(partial, 30);
    expect(s.kcal).toBe(361);
    expect(s.perServingKcal).toBe(361);
    expect(s.partial).toBe(true);
    expect(s.timeMin).toBe(30);
  });

  it("250 registry facts × 10 rows computes in < 10 ms (pin)", () => {
    const facts: NutritionFacts[] = Array.from({ length: 250 }, (_, i) => ({
      id: `ing-${i}`,
      nameEn: `Ingredient ${i}`,
      caloriesPer100g: 100 + (i % 300),
      proteinPer100g: i % 20,
      carbsPer100g: i % 40,
      fatPer100g: i % 15,
      fiberPer100g: i % 10,
      densityGperMl: i % 3 === 0 ? 1.02 : null,
    }));
    const rows: NutritionFormulaRow[] = Array.from({ length: 10 }, (_, i) => ({
      ingredientId: `ing-${(i * 17) % 250}`,
      amount: 25 + i,
      unit: i % 2 === 0 ? "g" : "ml",
    }));
    const t0 = performance.now();
    const r = computeRecipeNutrition({
      measureMode: "standard",
      servings: 4,
      targetPieces: 1,
      targetWeightPerPieceG: 500,
      rows,
      facts,
    });
    const elapsed = performance.now() - t0;
    expect(r.coverage).toEqual({ covered: 7, total: 10 });
    expect(r.skipped).toHaveLength(3);
    expect(elapsed).toBeLessThan(10);
  });
});
