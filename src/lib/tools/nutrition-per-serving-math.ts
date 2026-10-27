export interface NutritionBatchInput {
  totalKcal: number;
  servings: number;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  fiberG?: number | null;
}

export interface NutritionPerServingResult extends NutritionBatchInput {
  perServing: {
    kcal: number;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    fiberG: number | null;
  };
}

/** Divide known batch totals by the stated number of equal servings. */
export function calculateNutritionPerServing(input: NutritionBatchInput): NutritionPerServingResult | null {
  const { totalKcal, servings } = input;
  if (!Number.isFinite(totalKcal) || totalKcal < 0 || totalKcal > 10_000_000) return null;
  if (!Number.isInteger(servings) || servings < 1 || servings > 10_000) return null;

  const macros = [input.proteinG, input.carbsG, input.fatG, input.fiberG];
  if (macros.some((value) => value != null && (!Number.isFinite(value) || value < 0 || value > 1_000_000))) return null;
  const per = (value: number | null | undefined) => value == null ? null : Math.round((value / servings) * 10) / 10;

  return {
    ...input,
    perServing: {
      kcal: Math.round((totalKcal / servings) * 10) / 10,
      proteinG: per(input.proteinG),
      carbsG: per(input.carbsG),
      fatG: per(input.fatG),
      fiberG: per(input.fiberG),
    },
  };
}
