"use client";

/**
 * PHASE 2 — live nutrition calculator (client-side ONLY, no DB writes).
 * P5 fix: units WITHOUT a gram conversion (piece / pct / part —
 * `toGramsPer` null) are now genuinely SKIPPED from the sums and counted
 * in `missing`, instead of silently contributing their raw number as grams.
 * (quantityToGrams' raw pass-through exists for the baker's-% RECEIPT
 * projection; per-100g nutrition may not use it — a percent is not a mass.)
 *
 * Formula, per formula item:
 *   grams  = amount × unit.toGrams        (src/lib/units.ts registry)
 *   value  = (grams / 100) × nutrient_per_100g
 * Items with an ingredient missing nutrition data are SKIPPED (counted in
 * `missing`). Sums are divided by `servings` for per-serving rows.
 *
 * Output rows mirror the NUTRITION.SYS repeater shape (label / amount /
 * unit / dailyValue as strings) and the public NutritionRow projection.
 */

import { useCallback } from "react";
import { toGramsPer } from "@/lib/units";

export type CalculatorFormulaItem = {
  ingredientId: string;
  /** quantity in the row's unit (bakers % rows reuse this field) */
  amount: number;
  /** UNITS registry key; missing/unknown → skipped (no gram conversion) */
  unit?: string | null;
};

export type CalculatorIngredient = {
  id: string;
  /** optional labels — only used for the "missing data" warning text */
  nameFa?: string;
  nameEn?: string;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
};

/** Same shape as the editor's NutritionRow (strings — API zod parity). */
export type ComputedNutritionRow = {
  label: string;
  amount: string;
  unit: string;
  dailyValue: string;
};

export type NutritionComputation = {
  rows: ComputedNutritionRow[];
  /** names of ingredients skipped for missing nutrition data */
  missing: string[];
};

/** FDA daily reference values used for the %DV column. */
const DAILY_REFERENCES = {
  Calories: 2000, // kcal
  Protein: 50, // g
  Carbs: 300, // g
  Fat: 65, // g
  Fiber: 25, // g
} as const;

const fmt = (n: number): string =>
  Number.isFinite(n) ? String(Math.round(n * 10) / 10) : "0";

export function calculateNutrition(
  formulaItems: CalculatorFormulaItem[],
  ingredients: CalculatorIngredient[],
  servings: number,
): NutritionComputation {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const missing: string[] = [];
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

  for (const item of formulaItems) {
    const ing = byId.get(item.ingredientId);
    const per100 = ing
      ? [
          ing.caloriesPer100g,
          ing.proteinPer100g,
          ing.carbsPer100g,
          ing.fatPer100g,
          ing.fiberPer100g,
        ].filter((v): v is number => typeof v === "number")
      : [];
    // graceful skip — ingredient unknown or carries no nutrition data
    if (!ing || per100.length === 0) {
      missing.push(ing ? `${ing.nameEn ?? ing.id}` : item.ingredientId);
      continue;
    }
    /* P5 — mass-convertible units only: piece/pct/part rows have NO gram
       meaning, so they contribute NOTHING and surface in `missing`. */
    const per = toGramsPer(item.unit ?? "g");
    if (per === null) {
      missing.push(`${ing.nameEn ?? ing.id} (${item.unit ?? "g"})`);
      continue;
    }
    const grams = item.amount * per;
    const scale = grams / 100;
    totals.calories += (ing.caloriesPer100g ?? 0) * scale;
    totals.protein += (ing.proteinPer100g ?? 0) * scale;
    totals.carbs += (ing.carbsPer100g ?? 0) * scale;
    totals.fat += (ing.fatPer100g ?? 0) * scale;
    totals.fiber += (ing.fiberPer100g ?? 0) * scale;
  }

  const safeServings = servings > 0 ? servings : 1;
  const per = (n: number) => n / safeServings;
  const dv = (n: number, ref: number) => `${Math.round((n / ref) * 100)}`;

  const rows: ComputedNutritionRow[] = [
    { label: "Calories", amount: fmt(per(totals.calories)), unit: "kcal", dailyValue: dv(per(totals.calories), DAILY_REFERENCES.Calories) },
    { label: "Protein", amount: fmt(per(totals.protein)), unit: "g", dailyValue: dv(per(totals.protein), DAILY_REFERENCES.Protein) },
    { label: "Carbs", amount: fmt(per(totals.carbs)), unit: "g", dailyValue: dv(per(totals.carbs), DAILY_REFERENCES.Carbs) },
    { label: "Fat", amount: fmt(per(totals.fat)), unit: "g", dailyValue: dv(per(totals.fat), DAILY_REFERENCES.Fat) },
    { label: "Fiber", amount: fmt(per(totals.fiber)), unit: "g", dailyValue: dv(per(totals.fiber), DAILY_REFERENCES.Fiber) },
  ];

  return { rows, missing };
}

/**
 * Hook wrapper — memoizes the pure calculator over the live editor inputs
 * so the NUTRITION.SYS button always computes against current state.
 * Pure client-side: no fetch, no DB, no router involvement.
 */
export function useNutritionCalculator(input: {
  formulaItems: CalculatorFormulaItem[];
  servings: number;
  ingredients: CalculatorIngredient[];
}) {
  const { formulaItems, servings, ingredients } = input;
  const calculate = useCallback(
    () => calculateNutrition(formulaItems, ingredients, servings),
    [formulaItems, ingredients, servings],
  );
  return { calculate };
}
