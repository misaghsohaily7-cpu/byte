/**
 * A.1 — pure bread scaling math (no DB, no React).
 * A recipe is scaled from its FIRST baker's-mode variation: the target
 * weight replaces the formula's own target, everything else follows the
 * baker's percentages. Mirrors the pizza calculator's math exactly, so the
 * same dough yields the same grams in both tools.
 */

/** one formula row, pre-resolved to bilingual names by the server page */
export interface ScalerRow {
  nameFa: string;
  nameEn: string;
  /** baker's % (flour rows carry 100) */
  pct: number;
  isFlour: boolean;
  isWater: boolean;
  unit: string;
}

export interface ScalerRecipe {
  slug: string;
  titleFa: string;
  titleEn: string;
  variationNameFa: string;
  variationNameEn: string;
  rows: ScalerRow[];
}

export interface ScaledResult {
  totalG: number;
  rows: Array<ScalerRow & { grams: number }>;
  /** hydration % = Σ water baker's pct */
  hydration: number;
}

/**
 * Scale `recipe` to `count` × `targetWeight` grams of total dough.
 * Returns null when the recipe cannot be scaled (no flour row, no rows,
 * non-positive percentages) — the caller renders an "unscalable" state.
 * UX1 — optional `factor` (default 1) multiplies the target batch
 * (totalG and every row) — hydration and percentages are invariant.
 */
export function calcScaled(
  recipe: ScalerRecipe,
  targetWeight: number,
  count: number,
  factor = 1,
): ScaledResult | null {
  const rows = recipe.rows;
  if (rows.length === 0) return null;
  if (!rows.some((r) => r.isFlour)) return null;

  const totalPercent = rows.reduce((sum, r) => sum + r.pct, 0);
  if (totalPercent <= 0) return null;

  const totalG = targetWeight * count * factor;
  const flourNeeded = totalG / (totalPercent / 100);

  return {
    totalG,
    rows: rows.map((r) => ({ ...r, grams: (flourNeeded * r.pct) / 100 })),
    hydration: rows.filter((r) => r.isWater).reduce((sum, r) => sum + r.pct, 0),
  };
}

export { formatWeight, formatWeightIn, G_TO_OZ, OZ_TO_G, gramsToOz, ozToGrams } from "./dough-math";
