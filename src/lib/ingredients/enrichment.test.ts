import { describe, expect, it } from "vitest";
import {
  estimateNutritionPer100g,
  normalizeIngredientPhrase,
  resolveCanonicalTarget,
} from "./enrichment";

const CANONICAL = new Map<string, { id: string; nameEn: string }>([
  ["sea-salt", { id: "sea-salt", nameEn: "Sea Salt" }],
  ["salt-table", { id: "salt-table", nameEn: "Table Salt" }],
  ["water", { id: "water", nameEn: "Water" }],
  ["garlic", { id: "garlic", nameEn: "Garlic" }],
  ["garlic-powder", { id: "garlic-powder", nameEn: "Garlic Powder" }],
  ["egg-whole-fresh", { id: "egg-whole-fresh", nameEn: "Fresh Whole Egg" }],
  ["egg-yolk", { id: "egg-yolk", nameEn: "Egg Yolk" }],
  ["olive-oil", { id: "olive-oil", nameEn: "Olive Oil" }],
  ["herb-bay-leaf-dried", { id: "herb-bay-leaf-dried", nameEn: "Dried Bay Leaves" }],
  ["canola-oil", { id: "canola-oil", nameEn: "Canola Oil" }],
]);

describe("normalizeIngredientPhrase & resolveCanonicalTarget", () => {
  it("strips scraper units and resolves safe canonical equivalents", () => {
    expect(normalizeIngredientPhrase("quarts vegetable oil")).toBe("vegetable oil");
    expect(resolveCanonicalTarget({ id: "jw-kosher-salt", nameEn: "kosher salt" }, CANONICAL)).toBe("sea-salt");
    expect(resolveCanonicalTarget({ id: "jw-quarts-water", nameEn: "quarts water" }, CANONICAL)).toBe("water");
    expect(resolveCanonicalTarget({ id: "jw-garlic-cloves", nameEn: "garlic cloves" }, CANONICAL)).toBe("garlic");
    expect(resolveCanonicalTarget({ id: "online-egg-yolks", nameEn: "Egg Yolks" }, CANONICAL)).toBe("egg-yolk");
    expect(resolveCanonicalTarget({ id: "jw-bay-leaves", nameEn: "bay leaves" }, CANONICAL)).toBe("herb-bay-leaf-dried");
  });

  it("refuses unsafe merges for canonical rows, compounds, or mismatched forms", () => {
    expect(resolveCanonicalTarget({ id: "sea-salt", nameEn: "Sea Salt" }, CANONICAL)).toBeNull();
    expect(resolveCanonicalTarget({ id: "jw-kosher-salt-and-pepper-to-taste", nameEn: "Kosher salt and pepper to taste" }, CANONICAL)).toBeNull();
    expect(resolveCanonicalTarget({ id: "online-lamb-or-beef", nameEn: "lamb or beef" }, CANONICAL)).toBeNull();
    const onlyGarlic = new Map([["garlic", { id: "garlic", nameEn: "Garlic" }]]);
    expect(resolveCanonicalTarget({ id: "jw-garlic-powder", nameEn: "garlic powder" }, onlyGarlic)).toBeNull();
  });
});

describe("estimateNutritionPer100g", () => {
  it("maps core ingredient families to realistic USDA per-100g values", () => {
    expect(estimateNutritionPer100g({ id: "jw-kosher-salt", nameEn: "kosher salt", type: "salt" }).caloriesPer100g).toBe(0);
    expect(estimateNutritionPer100g({ id: "jw-quarts-water", nameEn: "quarts water", type: "water" }).caloriesPer100g).toBe(0);
    expect(estimateNutritionPer100g({ id: "online-vegetable-oil", nameEn: "Vegetable oil", type: "fat" })).toEqual({
      caloriesPer100g: 884,
      proteinPer100g: 0,
      carbsPer100g: 0,
      fatPer100g: 100,
      fiberPer100g: 0,
    });
    expect(estimateNutritionPer100g({ id: "jw-all-purpose-flour", nameEn: "all-purpose flour", type: "flour" }).caloriesPer100g).toBe(364);
    expect(estimateNutritionPer100g({ id: "jw-american-cheese", nameEn: "American cheese", type: "dairy" }).caloriesPer100g).toBe(371);
    expect(estimateNutritionPer100g({ id: "jw-worcestershire", nameEn: "Worcestershire", type: "liquid" }).caloriesPer100g).toBe(78);
    expect(estimateNutritionPer100g({ id: "jw-mystery-spice", nameEn: "Mystery Spice", type: "spice" }).caloriesPer100g).toBeGreaterThan(200);
  });
});
