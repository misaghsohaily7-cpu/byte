/**
 * A.1 — pure coffee ratio math (no DB, no React).
 *   coffee → water: waterG = coffeeG × ratio
 *   water → coffee: coffeeG = waterG / ratio
 */

import type { BrewMethod } from "./coffee-presets";

export type CoffeeInputType = "coffee" | "water";

export interface CoffeeResult {
  coffeeG: number;
  waterG: number;
  ratio: number;
}

export function calcCoffee(
  method: BrewMethod,
  ratio: number,
  inputType: CoffeeInputType,
  inputGrams: number,
): CoffeeResult {
  const r = ratio > 0 ? ratio : 1;
  const amount = inputGrams > 0 ? inputGrams : 0;
  if (inputType === "coffee") {
    return { coffeeG: amount, waterG: amount * r, ratio: r };
  }
  return { coffeeG: amount / r, waterG: amount, ratio: r };
}

export { formatWeight, formatWeightIn, G_TO_OZ, OZ_TO_G, gramsToOz, ozToGrams } from "./dough-math";
