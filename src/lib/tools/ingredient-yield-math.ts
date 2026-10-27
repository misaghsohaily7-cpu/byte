export type YieldMode = "loss" | "target";

export interface IngredientYieldResult {
  startG: number;
  usableG: number;
  lostG: number;
  lossPercent: number;
  mode: YieldMode;
}

/** User-supplied loss or final mass; no ingredient-specific yield is guessed. */
export function calculateIngredientYield(input: {
  startG: number;
  mode: YieldMode;
  lossPercent?: number;
  usableG?: number;
}): IngredientYieldResult | null {
  const { startG, mode } = input;
  if (!Number.isFinite(startG) || startG <= 0 || startG > 1_000_000) return null;
  let usableG: number;
  let lossPercent: number;
  if (mode === "loss") {
    const loss = input.lossPercent;
    if (typeof loss !== "number" || !Number.isFinite(loss) || loss < 0 || loss >= 100) return null;
    lossPercent = loss;
    usableG = startG * (1 - loss / 100);
  } else {
    const target = input.usableG;
    if (typeof target !== "number" || !Number.isFinite(target) || target <= 0 || target > startG) return null;
    usableG = target;
    lossPercent = (1 - target / startG) * 100;
  }
  return {
    startG: round1(startG),
    usableG: round1(usableG),
    lostG: round1(startG - usableG),
    lossPercent: round1(lossPercent),
    mode,
  };
}

const round1 = (value: number) => Math.round((value + Number.EPSILON) * 10) / 10;
