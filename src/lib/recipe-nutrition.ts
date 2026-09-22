/**
 * recipe-nutrition.ts — UI5 computed per-recipe nutrition (PURE, G3/G4/G1).
 *
 * No DB, no React, no request context: the public recipe page, the public
 * list page, and vitest share these rules. Server components call it through
 * src/lib/repositories/nutrition.ts (which owns the Prisma reads).
 *
 * G1 — DATA HONESTY:
 *   - an ingredient with NULL calories never contributes and never becomes 0;
 *   - a row whose unit has NO mass meaning (piece / pct) is SKIPPED and
 *     disclosed;
 *   - partial coverage is reported (covered / total), never rounded up to
 *     "complete";
 *   - per-serving is null when servings ≤ 0 (unknown ≠ 1).
 *
 * Grams per row are mode-aware (the app's own measure semantics):
 *   bakers   : amounts are PERCENTAGES → grams = totalG × pct / Σpct
 *              (totalG = targetPieces × targetWeightPerPieceG)
 *   standard : grams = amount × toGrams(unit)  — volume rows additionally
 *              scale by the ingredient's density (mass↔volume bridge), 1.0
 *              water basis when density is unset (units.ts registry rule)
 *   ratio    : amounts are PARTS → grams = parts × scaleGperPart
 *              (targetWeightPerPieceG when set, else 100 — partsToGrams rule)
 */

import { UNITS, isUnitKey, toGramsPer } from "@/lib/units";

export type CalcMode = "bakers" | "standard" | "ratio";

/** One formula row as the repository reads it (raw DB shape). */
export type NutritionFormulaRow = {
  ingredientId: string;
  /** bakersPct column: percent in bakers mode, quantity/parts in the others */
  amount: number;
  unit?: string | null;
};

/** The registry facts the math needs (Ingredient columns). */
export type NutritionFacts = {
  id: string;
  nameFa?: string;
  nameEn?: string;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  densityGperMl?: number | null;
};

export type RecipeNutritionInput = {
  measureMode: CalcMode;
  /** recipe servings; ≤0 / null → perServing null */
  servings?: number | null;
  targetPieces: number;
  targetWeightPerPieceG: number;
  rows: NutritionFormulaRow[];
  facts: NutritionFacts[];
};

export type MacroTotals = {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
};

export type RecipeNutrition = MacroTotals & {
  /** per-serving macros; null when servings is unknown/zero (G1) */
  perServing: MacroTotals | null;
  /** rows that CONTRIBUTED (had grams + calorie data) vs all rows */
  coverage: { covered: number; total: number };
  /** disclosed non-contributing rows: "<id> (reason)" */
  skipped: string[];
};

/** A compact row summary for the list card badge (serializable to a client prop). */
export type RecipeCalorieSummary = {
  kcal: number;
  perServingKcal: number | null;
  /** true when coverage.covered < coverage.total (badge shows kcal*) */
  partial: boolean;
  coverage: { covered: number; total: number };
  /** prep + cook minutes (badge "250 kcal · 30m") */
  timeMin: number;
};

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Grams for one row, or null when the row has no mass meaning in its mode.
 * Mirrors the builder's kitchenGramsOf / partsToGrams semantics.
 * (Volume rows get the ingredient density applied by the caller.)
 */
export function rowGrams(
  row: NutritionFormulaRow,
  mode: CalcMode,
  totalG: number,
  sumPct: number,
  scaleGperPart: number,
): number | null {
  if (mode === "bakers") {
    // percentages have no mass until anchored to the batch total
    if (totalG <= 0 || sumPct <= 0) return null;
    return (totalG * row.amount) / sumPct;
  }
  if (mode === "ratio") {
    // parts × grams-per-part (never guessed: scale is set, else 100)
    return row.amount * scaleGperPart;
  }
  // standard — units registry; piece/pct are NOT mass-convertible
  const per = toGramsPer(row.unit ?? "g");
  if (per === null) return null;
  return row.amount * per;
}

/**
 * Volume rows need the ingredient's density to become mass. Split out so the
 * caller (the loop below) can apply it per INGREDIENT, not per unit registry.
 */
function volumeDensityFactor(unit: string | null | undefined, density: number | null | undefined): number {
  const key = unit ?? "g";
  if (isUnitKey(key) && UNITS[key].kind === "volume") {
    return typeof density === "number" && density > 0 ? density : 1;
  }
  return 1;
}

export function computeRecipeNutrition(input: RecipeNutritionInput): RecipeNutrition {
  const { measureMode, servings, targetPieces, targetWeightPerPieceG, rows, facts } = input;
  const byId = new Map(facts.map((f) => [f.id, f]));

  const totalG = targetPieces * targetWeightPerPieceG;
  const sumPct = rows.reduce((s, r) => s + (Number.isFinite(r.amount) ? r.amount : 0), 0);
  const scaleGperPart = targetWeightPerPieceG > 0 ? targetWeightPerPieceG : 100;

  const totals: MacroTotals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
  const skipped: string[] = [];
  let covered = 0;

  for (const row of rows) {
    const ing = byId.get(row.ingredientId);
    if (!ing || ing.caloriesPer100g === null) {
      skipped.push(`${row.ingredientId} (no nutrition data)`);
      continue;
    }
    let grams = rowGrams(row, measureMode, totalG, sumPct, scaleGperPart);
    if (grams === null) {
      const reason =
        measureMode === "bakers"
          ? "bakers %"
          : row.unit ?? (measureMode === "ratio" ? "part" : "unit");
      skipped.push(`${row.ingredientId} (${reason})`);
      continue;
    }
    if (measureMode === "standard") {
      grams *= volumeDensityFactor(row.unit, ing.densityGperMl);
    }
    const scale = grams / 100;
    totals.kcal += ing.caloriesPer100g * scale;
    totals.proteinG += (ing.proteinPer100g ?? 0) * scale;
    totals.carbsG += (ing.carbsPer100g ?? 0) * scale;
    totals.fatG += (ing.fatPer100g ?? 0) * scale;
    totals.fiberG += (ing.fiberPer100g ?? 0) * scale;
    covered += 1;
  }

  const safeServings = typeof servings === "number" && servings > 0 ? servings : null;
  const perServing: MacroTotals | null = safeServings
    ? {
        kcal: round1(totals.kcal / safeServings),
        proteinG: round1(totals.proteinG / safeServings),
        carbsG: round1(totals.carbsG / safeServings),
        fatG: round1(totals.fatG / safeServings),
        fiberG: round1(totals.fiberG / safeServings),
      }
    : null;

  return {
    kcal: round1(totals.kcal),
    proteinG: round1(totals.proteinG),
    carbsG: round1(totals.carbsG),
    fatG: round1(totals.fatG),
    fiberG: round1(totals.fiberG),
    perServing,
    coverage: { covered, total: rows.length },
    skipped,
  };
}

/** Compact summary for the list badge (and the JSON-serializable page prop). */
export function toCalorieSummary(
  nutrition: RecipeNutrition,
  timeMin: number,
): RecipeCalorieSummary {
  return {
    kcal: nutrition.kcal,
    perServingKcal: nutrition.perServing?.kcal ?? null,
    partial: nutrition.coverage.covered < nutrition.coverage.total,
    coverage: nutrition.coverage,
    timeMin,
  };
}
