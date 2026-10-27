import { describe, expect, it } from "vitest";
import { calculateNutrition } from "./use-nutrition-calculator";
import type { CalculatorIngredient, CalculatorFormulaItem } from "./use-nutrition-calculator";

const ing = (over: Partial<CalculatorIngredient> & { id: string }): CalculatorIngredient => ({
  caloriesPer100g: null,
  proteinPer100g: null,
  carbsPer100g: null,
  fatPer100g: null,
  fiberPer100g: null,
  ...over,
});

const flour: CalculatorIngredient = ing({
  id: "flour",
  nameEn: "Wheat Flour",
  caloriesPer100g: 250,
  proteinPer100g: 10,
  carbsPer100g: 50,
  fatPer100g: 5,
  fiberPer100g: 2,
});
const milk: CalculatorIngredient = ing({
  id: "milk",
  nameEn: "Milk",
  caloriesPer100g: 100,
  proteinPer100g: 5,
  carbsPer100g: 20,
  fatPer100g: 1,
  fiberPer100g: 3,
  cupWeightG: 240,
});

describe("calculateNutrition", () => {
  /* flour 200 g → ×2 scale · milk 1 cup (240 g) → ×2.4 scale
     totals: kcal 500+240=740 · protein 20+12=32 · carbs 100+48=148
             fat 10+2.4=12.4 · fiber 4+7.2=11.2 → ÷2 servings */
  const items: CalculatorFormulaItem[] = [
    { ingredientId: "flour", amount: 200, unit: "g" },
    { ingredientId: "milk", amount: 1, unit: "cup" },
  ];
  const result = calculateNutrition(items, [flour, milk], 2);

  it("sums per-100g values through unit conversions and divides by servings", () => {
    const byLabel = new Map(result.rows.map((r) => [r.label, r]));
    expect(byLabel.get("Calories")?.amount).toBe("370"); // 740 / 2
    expect(byLabel.get("Protein")?.amount).toBe("16"); // 32 / 2
    expect(byLabel.get("Carbs")?.amount).toBe("74"); // 148 / 2
    expect(byLabel.get("Fat")?.amount).toBe("6.2"); // 12.4 / 2
    expect(byLabel.get("Fiber")?.amount).toBe("5.6"); // 11.2 / 2
  });

  it("emits the %DV column (FDA references)", () => {
    const byLabel = new Map(result.rows.map((r) => [r.label, r]));
    expect(byLabel.get("Calories")?.dailyValue).toBe("19"); // 370/2000 → 18.5 → 19
    expect(byLabel.get("Protein")?.dailyValue).toBe("32"); // 16/50
    expect(byLabel.get("Carbs")?.dailyValue).toBe("25"); // 74/300 → 24.67 → 25
    expect(byLabel.get("Fat")?.dailyValue).toBe("10"); // 6.2/65 → 9.54 → 10
    expect(byLabel.get("Fiber")?.dailyValue).toBe("22"); // 5.6/25 → 22.4 → 22
  });

  it("carries the row units (kcal / g)", () => {
    const byLabel = new Map(result.rows.map((r) => [r.label, r]));
    expect(byLabel.get("Calories")?.unit).toBe("kcal");
    expect(byLabel.get("Protein")?.unit).toBe("g");
  });

  it("counts unknown ids and nutrition-less ingredients in `missing`", () => {
    const tofu = ing({ id: "tofu", nameEn: "Tofu" }); // all-null nutrition
    const result2 = calculateNutrition(
      [
        { ingredientId: "ghost", amount: 50, unit: "g" }, // not in the registry
        { ingredientId: "tofu", amount: 100, unit: "g" }, // no data
      ],
      [tofu],
      1,
    );
    expect(result2.missing).toEqual(["ghost", "Tofu"]);
    // nothing contributed → all zero rows
    expect(result2.rows.every((r) => r.amount === "0")).toBe(true);
  });

  it("SKIPS non-convertible unit rows (P5 fix — raw ≠ grams)", () => {
    /* The old behavior passed a "part" row's raw number through as grams
       (100 part == 100 g == 250 kcal). P5: piece/pct/part carry NO mass
       meaning → the row contributes nothing and reports into `missing`. */
    const result2 = calculateNutrition(
      [{ ingredientId: "flour", amount: 100, unit: "part" }],
      [flour],
      1,
    );
    expect(result2.rows[0].amount).toBe("0");
    expect(result2.missing).toEqual(["Wheat Flour (part)"]);
  });

  it("mixes convertible and piece rows: grams count, pieces only report", () => {
    const egg = ing({ id: "egg", nameEn: "Egg", caloriesPer100g: 143, proteinPer100g: 13 });
    const result2 = calculateNutrition(
      [
        { ingredientId: "flour", amount: 100, unit: "g" }, // 250 kcal
        { ingredientId: "egg", amount: 2, unit: "piece" }, // skipped + reported
      ],
      [flour, egg],
      1,
    );
    expect(result2.rows[0].amount).toBe("250"); // flour only
    expect(result2.rows[1].amount).toBe("10"); // flour protein only — no egg
    expect(result2.missing).toEqual(["Egg (piece)"]);
  });

  it("guards servings ≤ 0 (divide by 1)", () => {
    const result2 = calculateNutrition(
      [{ ingredientId: "flour", amount: 100, unit: "g" }],
      [flour],
      0,
    );
    expect(result2.rows[0].amount).toBe("250");
  });
});
