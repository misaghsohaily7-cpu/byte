/**
 * recipes-sort.ts — Rail E9 Win 3: the public /recipes sort comparator, PURE
 * so ordering (including the null-calorie rule) is unit-tested without React.
 *
 * Reuses the UI5 nutrition data already SSR'd for the badges (no new math):
 * the caller passes a `kcalOf(slug)` lookup, and a recipe with NO known
 * calories always sorts LAST — in both low→high and high→low directions —
 * because "unknown" must never masquerade as the smallest/biggest value (G1).
 */

export const RECIPE_SORTS = ["az", "time", "vars", "calories", "calories-desc"] as const;
export type RecipeSort = (typeof RECIPE_SORTS)[number];

export function isRecipeSort(value: string): value is RecipeSort {
  return (RECIPE_SORTS as readonly string[]).includes(value);
}

export interface SortableRecipe {
  slug: string;
  title_fa: string;
  title_en: string;
  prep_min: number;
  cook_min: number;
  variations: readonly unknown[];
}

export function compareRecipes(
  a: SortableRecipe,
  b: SortableRecipe,
  sort: RecipeSort,
  opts: { isFa: boolean; kcalOf: (slug: string) => number | null },
): number {
  const az = () => {
    const ta = opts.isFa ? a.title_fa : a.title_en;
    const tb = opts.isFa ? b.title_fa : b.title_en;
    return ta.localeCompare(tb, opts.isFa ? "fa" : "en");
  };

  if (sort === "time") return a.prep_min + a.cook_min - (b.prep_min + b.cook_min);
  if (sort === "vars") return b.variations.length - a.variations.length;
  if (sort === "calories" || sort === "calories-desc") {
    const ka = opts.kcalOf(a.slug);
    const kb = opts.kcalOf(b.slug);
    const aKnown = typeof ka === "number" && Number.isFinite(ka);
    const bKnown = typeof kb === "number" && Number.isFinite(kb);
    if (!aKnown && !bKnown) return az();
    if (!aKnown) return 1; // unknown always last
    if (!bKnown) return -1;
    return sort === "calories" ? (ka as number) - (kb as number) : (kb as number) - (ka as number);
  }
  return az();
}

/** Convenience: stable sort a copy of the list by the given recipe sort. */
export function sortRecipes<T extends SortableRecipe>(
  recipes: readonly T[],
  sort: RecipeSort,
  opts: { isFa: boolean; kcalOf: (slug: string) => number | null },
): T[] {
  return [...recipes].sort((a, b) => compareRecipes(a, b, sort, opts));
}
