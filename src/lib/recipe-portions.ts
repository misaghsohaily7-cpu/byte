/** A variation's explicit serving count takes precedence over the legacy default. */
export function effectiveServings(variation: { servings?: number | null }, recipe: { servings?: number | null }): number | null {
  for (const value of [variation.servings, recipe.servings]) {
    if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

export function recipeMatchesVertical(recipe: { vertical: string; secondary_verticals?: string[] }, vertical: string): boolean {
  return recipe.vertical === vertical || Boolean(recipe.secondary_verticals?.includes(vertical));
}
