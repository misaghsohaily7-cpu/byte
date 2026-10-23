import { describe, expect, it } from "vitest";
import { effectiveServings, recipeMatchesVertical } from "./recipe-portions";
import { computeRecipeNutrition } from "./recipe-nutrition";

describe("variation servings and secondary verticals", () => {
  it("uses the variation override and preserves legacy defaults", () => {
    expect(effectiveServings({ servings: 6 }, { servings: 4 })).toBe(6);
    expect(effectiveServings({}, { servings: 4 })).toBe(4);
    expect(effectiveServings({ servings: null }, { servings: 4 })).toBe(4);
    expect(effectiveServings({ servings: 0 }, { servings: 0 })).toBeNull();
    expect(effectiveServings({ servings: 2.5 }, {})).toBeNull();
  });
  it("matches either world without changing the primary", () => {
    const recipe = { vertical: "cooking", secondary_verticals: ["bakery"] };
    expect(recipeMatchesVertical(recipe, "cooking")).toBe(true);
    expect(recipeMatchesVertical(recipe, "bakery")).toBe(true);
    expect(recipeMatchesVertical(recipe, "coffee")).toBe(false);
    expect(recipe.vertical).toBe("cooking");
    expect(recipeMatchesVertical({ vertical: "bakery" }, "bakery")).toBe(true);
  });
  it("six 250g dough pieces are six servings; doubling the batch keeps each serving unchanged", () => {
    const calculate = (scale: number) => computeRecipeNutrition({
      measureMode: "bakers", targetPieces: 6 * scale, targetWeightPerPieceG: 250,
      servings: 6 * scale,
      rows: [{ ingredientId: "flour", amount: 100, unit: "g" }, { ingredientId: "water", amount: 50, unit: "g" }],
      facts: [{ id: "flour", caloriesPer100g: 360, proteinPer100g: 12, carbsPer100g: 70, fatPer100g: 1, fiberPer100g: 2 }, { id: "water", caloriesPer100g: 0, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 0, fiberPer100g: 0 }],
    });
    expect(calculate(1).kcal).toBe(3600);
    expect(calculate(1).perServing?.kcal).toBe(600);
    expect(calculate(2).kcal).toBe(7200);
    expect(calculate(2).perServing).toEqual(calculate(1).perServing);
  });
});
