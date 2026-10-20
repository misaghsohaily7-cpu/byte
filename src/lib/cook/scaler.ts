/**
 * scaler.ts (CM1) — VERTICAL-AGNOSTIC, mode-aware ingredient scaling.
 *
 * Pure. The recipe's OWN measure_mode decides the control + math (G2): this
 * is NOT bread-specific — a soup (standard), a cake (bakers) and a cold brew
 * (ratio) all run through the same adapter. Bakers/ratio reuse the shared
 * `rowGrams` oracle (src/lib/recipe-nutrition) so Cook Mode can never drift
 * from the public nutrition math.
 */
import { rowGrams } from "@/lib/recipe-nutrition";

export type CookMode = "bakers" | "standard" | "ratio";

export type CookRow = {
  ingredient: string;
  /** bakersPct column: % (bakers) | quantity in `unit` (standard) | parts (ratio) */
  amount: number;
  unit?: string;
  isFlour?: boolean;
  isWater?: boolean;
};

export type CookFormula = {
  measureMode: CookMode;
  servings?: number;
  targetPieces: number;
  targetWeightPerPieceG: number;
  rows: CookRow[];
};

export type ScaleTarget = {
  servings?: number;
  pieces?: number;
  weightPerPieceG?: number;
  /** ratio only — 1 unit = the parts multiplier */
  cups?: number;
};

export type ScaledRow = CookRow & { scaled: number; displayUnit: string };

export function hasFormula(f: CookFormula): boolean {
  return f.rows.length > 0;
}

export function scaleIngredients(f: CookFormula, target: ScaleTarget): ScaledRow[] {
  if (f.rows.length === 0) return [];

  if (f.measureMode === "standard") {
    const base = f.servings && f.servings > 0 ? f.servings : 4;
    const desired = target.servings && target.servings > 0 ? target.servings : base;
    const factor = desired / base;
    return f.rows.map((r) => ({ ...r, scaled: r.amount * factor, displayUnit: r.unit ?? "" }));
  }

  if (f.measureMode === "bakers") {
    const pieces = target.pieces && target.pieces > 0 ? target.pieces : f.targetPieces;
    const wpp =
      target.weightPerPieceG && target.weightPerPieceG > 0
        ? target.weightPerPieceG
        : f.targetWeightPerPieceG;
    const totalG = pieces * wpp;
    const sumPct = f.rows.reduce((s, r) => s + (Number.isFinite(r.amount) ? r.amount : 0), 0);
    return f.rows.map((r) => ({
      ...r,
      scaled: rowGrams({ amount: r.amount, unit: r.unit }, "bakers", totalG, sumPct, 0) ?? 0,
      displayUnit: "g",
    }));
  }

  // ratio
  const cups = target.cups && target.cups > 0 ? target.cups : 1;
  const base = f.targetWeightPerPieceG > 0 ? f.targetWeightPerPieceG : 100;
  const scaleGperPart = base * cups;
  return f.rows.map((r) => ({
    ...r,
    scaled: rowGrams({ amount: r.amount, unit: r.unit }, "ratio", 0, 0, scaleGperPart) ?? 0,
    displayUnit: "g",
  }));
}

/** grams/ml rounded to 1 decimal (trailing .0 dropped). */
export function formatAmount(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** friendly piece fractions (½, ¼, ¾, ⅓, ⅔) then decimals. */
export function formatPieces(n: number): string {
  const whole = Math.floor(n);
  const frac = Math.round((n - whole) * 100) / 100;
  const FRAC: Record<string, string> = {
    "0.25": "¼",
    "0.5": "½",
    "0.75": "¾",
    "0.33": "⅓",
    "0.67": "⅔",
  };
  if (frac === 0) return String(whole);
  const sym = FRAC[String(frac)];
  if (!sym) return formatAmount(n);
  return whole > 0 ? `${whole}${sym}` : sym;
}

/** stable identity for a variation choice. */
export function cookVariationKey(slug: string, variationSlug: string): string {
  return `${slug}:${variationSlug}`;
}
