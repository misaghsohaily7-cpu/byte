/** Public navigation helpers for the selected recipe variation's Cook Mode. */
export function cookModeHref(recipeSlug: string, variationSlug: string): string {
  return `/recipes/${encodeURIComponent(recipeSlug)}/cook?variation=${encodeURIComponent(variationSlug)}`;
}

export function variationHref(recipeSlug: string, variationSlug: string): string {
  return `/recipes/${encodeURIComponent(recipeSlug)}/${encodeURIComponent(variationSlug)}`;
}
