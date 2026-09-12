/**
 * T3 — pure dough math for the tools calculators (no DB, no React).
 * Ported from the proven WP shortcodes:
 *   pizza: totalPercent = 100 + Σ(additions) → flour = target / (total/100)
 *   pasta: totalFlour = servings × flourPerServing → each = flour × ratio
 */

import { pizzaPresetRows } from "./dough-presets";
import type { PastaPreset, PizzaFormulaRow, PizzaVariantPreset } from "./dough-presets";

export const G_TO_OZ = 0.035274;
export const OZ_TO_G = 28.3495;

export interface DoughRow {
  key: string;
  grams: number;
  /** pizza — baker's % (flour = 100) */
  pct?: number;
  /** pizza — the flour row(s) the percentages are anchored to (UX2) */
  isFlour?: boolean;
  /** pasta — ratio to flour (flour = 1) */
  ratio?: number;
  /** S1 — bilingual display name carried through from the resolved formula */
  nameFa?: string;
  nameEn?: string;
}

export interface DoughResult {
  totalG: number;
  rows: DoughRow[];
}

/**
 * S1 — a generic pizza formula: ANY percentages record, not just the classic
 * 7-key preset. DB-sourced formulas may carry rows beyond water/yeast/malt/
 * salt/oil/starter (milk, egg, …) — totalPercent = flour rows + Σ(all
 * non-flour pcts), so every row computes correctly.
 */
export interface PizzaFormulaInput {
  key: string;
  rows: PizzaFormulaRow[];
}

/**
 * Pizza — baker's-% to grams for `count` pizzas of `weightPerPizzaG` each.
 * Accepts a classic preset (converted via pizzaPresetRows) or any generic
 * formula rows (S1 DB-resolved). Identical math to the bread-scaler
 * (calcScaled): flourNeeded = totalG / (totalPercent / 100).
 * UX1 — optional `factor` (default 1) multiplies EVERY gram output and the
 * total: the ScaleMultiplier drives it, the math stays pure.
 */
export function calcPizza(
  dough: PizzaVariantPreset | PizzaFormulaInput,
  count: number,
  weightPerPizzaG: number,
  factor = 1,
): DoughResult {
  const rows: PizzaFormulaRow[] =
    "rows" in dough ? dough.rows : pizzaPresetRows(dough);
  const isFlourRow = (r: PizzaFormulaRow) => r.isFlour ?? r.key === "flour";
  const totalPercent = rows.reduce((s, r) => s + r.pct, 0);
  const totalG = count * weightPerPizzaG * factor;
  const flour = totalPercent > 0 ? totalG / (totalPercent / 100) : totalG;
  const g = (pct: number) => (flour * pct) / 100;
  return {
    totalG,
    rows: rows.map((r) => ({
      key: r.key,
      grams: g(r.pct),
      pct: r.pct,
      isFlour: isFlourRow(r),
      ...(r.nameFa !== undefined ? { nameFa: r.nameFa } : {}),
      ...(r.nameEn !== undefined ? { nameEn: r.nameEn } : {}),
    })),
  };
}

/** Pasta — flour ratios to grams for `servings` × `flourPerServingG`.
 *  UX1 — optional `factor` (default 1) scales the whole batch. */
export function calcPasta(
  dough: PastaPreset,
  servings: number,
  flourPerServingG: number,
  factor = 1,
): DoughResult {
  const totalFlour = servings * flourPerServingG * factor;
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
