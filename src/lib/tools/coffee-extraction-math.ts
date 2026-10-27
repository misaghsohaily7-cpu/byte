export interface CoffeeExtractionResult {
  coffeeDoseG: number;
  beverageG: number;
  tdsPercent: number;
  dissolvedSolidsG: number;
  extractionYieldPercent: number;
  referenceBand: "below" | "within" | "above";
}

/** Approximate extraction yield = beverage mass × measured TDS ÷ dry dose. */
export function calculateCoffeeExtraction(input: {
  coffeeDoseG: number;
  beverageG: number;
  tdsPercent: number;
}): CoffeeExtractionResult | null {
  const { coffeeDoseG, beverageG, tdsPercent } = input;
  if (![coffeeDoseG, beverageG, tdsPercent].every(Number.isFinite)) return null;
  if (coffeeDoseG <= 0 || coffeeDoseG > 500 || beverageG <= 0 || beverageG > 5000 || tdsPercent <= 0 || tdsPercent > 10) return null;
  const dissolvedSolidsG = beverageG * tdsPercent / 100;
  const extractionYieldPercent = dissolvedSolidsG / coffeeDoseG * 100;
  return {
    coffeeDoseG: round2(coffeeDoseG),
    beverageG: round2(beverageG),
    tdsPercent: round2(tdsPercent),
    dissolvedSolidsG: round2(dissolvedSolidsG),
    extractionYieldPercent: round2(extractionYieldPercent),
    referenceBand: extractionYieldPercent < 18 ? "below" : extractionYieldPercent <= 22 ? "within" : "above",
  };
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
