export interface BeverageBatchIngredient {
  id: string;
  name: string;
  amount: number;
  unit: string;
}

export interface BeverageBatchResult {
  basis: "servings" | "volume";
  factor: number;
  baseServings: number | null;
  targetServings: number | null;
  targetVolumeMl: number | null;
  ingredients: Array<BeverageBatchIngredient & { scaledAmount: number }>;
}

/** Scales a beverage formula linearly by serving count or target yield volume. */
export function scaleBeverageBatch(input: ({
  basis?: "servings";
  baseServings: number;
  targetServings: number;
  ingredients: BeverageBatchIngredient[];
} | {
  basis: "volume";
  baseVolumeMl: number;
  targetVolumeMl: number;
  ingredients: BeverageBatchIngredient[];
})): BeverageBatchResult | null {
  const basis = input.basis ?? "servings";
  if (input.basis === "volume") {
    if (![input.baseVolumeMl, input.targetVolumeMl].every((n) => Number.isFinite(n) && n > 0 && n <= 1_000_000)) return null;
  } else if (![input.baseServings, input.targetServings].every((n) => Number.isInteger(n) && n > 0 && n <= 10_000)) {
    return null;
  }
  const rows = input.ingredients.filter((item) => item.name.trim() || Number.isFinite(item.amount));
  if (!rows.length || rows.some((item) => !item.name.trim() || !item.unit.trim() || !Number.isFinite(item.amount) || item.amount < 0 || item.amount > 1_000_000)) return null;
  const factor = input.basis === "volume" ? input.targetVolumeMl / input.baseVolumeMl : input.targetServings / input.baseServings;
  return {
    basis,
    factor,
    baseServings: input.basis === "volume" ? null : input.baseServings,
    targetServings: input.basis === "volume" ? null : input.targetServings,
    targetVolumeMl: input.basis === "volume" ? input.targetVolumeMl : null,
    ingredients: rows.map((item) => ({ ...item, scaledAmount: round3(item.amount * factor) })),
  };
}

const round3 = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;
