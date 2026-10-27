export type PublishGateRow = {
  isFlour?: boolean;
  bakersPct: number;
  unit?: string | null;
};

export type PublishGateStep = { text_fa?: unknown; text_en?: unknown };

export type PublishGateVariation = {
  measureMode?: string | null;
  targetPieces: number;
  targetWeightPerPieceG: number;
  steps: readonly PublishGateStep[];
  formula: readonly PublishGateRow[];
};

export type PublishGateRecipe = {
  titleFa: string;
  titleEn: string;
  servings: number;
  variations: readonly PublishGateVariation[];
};

/** Master visibility follows the localized publish intent: either language. */
export function isRecipePublished(statusFa: string, statusEn: string): boolean {
  return statusFa === "published" || statusEn === "published";
}

/** Server-side completeness gate shared by every recipe publish/approval path. */
export function recipePublishBlockers(recipe: PublishGateRecipe): string[] {
  const blockers: string[] = [];
  if (!recipe.titleFa.trim()) blockers.push("titleFa");
  if (!recipe.titleEn.trim()) blockers.push("titleEn");

  const validVariations = recipe.variations.filter((variation) => {
    const rows = variation.formula.filter((row) => Number.isFinite(row.bakersPct) && row.bakersPct > 0);
    const hasCompleteSteps =
      variation.steps.length > 0 &&
      variation.steps.every(
        (step) =>
          typeof step.text_fa === "string" &&
          step.text_fa.trim().length > 0 &&
          typeof step.text_en === "string" &&
          step.text_en.trim().length > 0,
      );
    if (!rows.length || !hasCompleteSteps) return false;

    const mode = variation.measureMode ?? "bakers";
    if (mode === "standard") return recipe.servings > 0;
    if (mode === "ratio") return variation.targetWeightPerPieceG > 0;
    return (
      rows.some((row) => row.isFlour) &&
      variation.targetPieces > 0 &&
      variation.targetWeightPerPieceG > 0
    );
  });

  if (recipe.variations.length === 0 || validVariations.length !== recipe.variations.length) {
    blockers.push("completeVariation");
  }
  return blockers;
}
