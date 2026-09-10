/**
 * T3 — pure dough math for the tools calculators (no DB, no React).
 * Ported from the proven WP shortcodes:
 *   pizza: totalPercent = 100 + Σ(additions) → flour = target / (total/100)
 *   pasta: totalFlour = servings × flourPerServing → each = flour × ratio
 */

import type { PastaPreset, PizzaPreset } from "./dough-presets";

export const G_TO_OZ = 0.035274;
export const OZ_TO_G = 28.3495;

export interface DoughRow {
  key: string;
  grams: number;
  /** pizza — baker's % (flour = 100) */
  pct?: number;
  /** pasta — ratio to flour (flour = 1) */
  ratio?: number;
}

export interface DoughResult {
  totalG: number;
  rows: DoughRow[];
}

/** Pizza — baker's-% to grams for `count` pizzas of `weightPerPizzaG` each. */
export function calcPizza(
  dough: PizzaPreset,
  count: number,
  weightPerPizzaG: number,
): DoughResult {
  const totalPercent = 100 + dough.water + dough.yeast + dough.malt + dough.salt + dough.oil + dough.starter;
  const totalG = count * weightPerPizzaG;
  const flour = totalG / (totalPercent / 100);
  const g = (pct: number) => (flour * pct) / 100;
  return {
    totalG,
    rows: [
      { key: "flour", grams: flour, pct: 100 },
      { key: "water", grams: g(dough.water), pct: dough.water },
      { key: "yeast", grams: g(dough.yeast), pct: dough.yeast },
      { key: "malt", grams: g(dough.malt), pct: dough.malt },
      { key: "salt", grams: g(dough.salt), pct: dough.salt },
      { key: "oil", grams: g(dough.oil), pct: dough.oil },
      { key: "starter", grams: g(dough.starter), pct: dough.starter },
    ],
  };
}

/** Pasta — flour ratios to grams for `servings` × `flourPerServingG`. */
export function calcPasta(
  dough: PastaPreset,
  servings: number,
  flourPerServingG: number,
): DoughResult {
  const totalFlour = servings * flourPerServingG;
  const rows: DoughRow[] = [{ key: "flour", grams: totalFlour, ratio: 1 }];
  let total = totalFlour;
  for (const [key, ratio] of Object.entries(dough.ratios)) {
    const grams = totalFlour * ratio;
    rows.push({ key, grams, ratio });
    total += grams;
  }
  return { totalG: total, rows };
}

export function gramsToOz(grams: number): number {
  return grams * G_TO_OZ;
}

export function ozToGrams(oz: number): number {
  return oz * OZ_TO_G;
}

/**
 * Weight formatting: ≥1000 g → kg with 2 decimals, else g with 1 decimal.
 * (`unit = "oz"` converts first, then formats with a fixed `oz` suffix.)
 */
export function formatWeight(grams: number): string {
  if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
  return `${grams.toFixed(1)} g`;
}

export function formatWeightIn(grams: number, unit: "g" | "oz"): string {
  if (unit === "oz") return `${gramsToOz(grams).toFixed(1)} oz`;
  return formatWeight(grams);
}
