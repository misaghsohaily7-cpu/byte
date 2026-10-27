export type BrineBasis = "water" | "produce" | "produce-water";

export interface BrineSaltInput {
  waterG: number;
  produceG: number;
  percent: number;
  basis: BrineBasis;
}

export interface BrineSaltResult {
  basis: BrineBasis;
  baseMassG: number;
  saltG: number;
  percent: number;
}

/**
 * Calculates salt from a percentage explicitly relative to water, produce,
 * or their combined weight. It does not prescribe a safe fermentation ratio.
 */
export function calculateBrineSalt(input: BrineSaltInput): BrineSaltResult | null {
  const { waterG, produceG, percent, basis } = input;
  if (
    !Number.isFinite(waterG) || waterG < 0 ||
    !Number.isFinite(produceG) || produceG < 0 ||
    !Number.isFinite(percent) || percent <= 0 || percent >= 100
  ) return null;

  const baseMassG = basis === "water"
    ? waterG
    : basis === "produce"
      ? produceG
      : waterG + produceG;
  if (!Number.isFinite(baseMassG) || baseMassG <= 0) return null;

  return {
    basis,
    baseMassG,
    saltG: Math.round(baseMassG * percent) / 100,
    percent,
  };
}
