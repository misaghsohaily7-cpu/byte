import { normalizeFa } from "@/data/shared";
import { recipeIngredientIds } from "@/lib/public-content-filters";
import { recipeMatchesVertical } from "@/lib/recipe-portions";
import type { Ingredient, RecipeFamily } from "@/data/types";

export type IngredientMatchMode = "all" | "any";

export const INGREDIENT_TYPE_LABELS: Record<Ingredient["type"], { fa: string; en: string }> = {
  flour: { fa: "آرد و غلات", en: "Flours & Grains" },
  water: { fa: "مایعات و پایه", en: "Liquids & Bases" },
  salt: { fa: "نمک و چاشنی", en: "Salt & Seasoning" },
  leaven: { fa: "مخمر و پف‌دهنده", en: "Leaveners" },
  fat: { fa: "چربی و لبنیات", en: "Fats & Dairy" },
  additive: { fa: "پروتئین، سبزی و افزودنی", en: "Proteins, Produce & Add-ins" },
};

export type IngredientMatchedRecipe = {
  recipe: RecipeFamily;
  matchedIngredientIds: string[];
  matchedCount: number;
  selectedCount: number;
  totalIngredients: number;
};

export type FacetedIngredientRow = {
  ingredient: Ingredient;
  totalCount: number;
  compatibleCount: number;
  selected: boolean;
};

/**
 * Builds a fast lookup map from `recipe.slug` to its deduplicated ingredient ID set.
 */
export function buildRecipeIngredientIndex(recipes: readonly RecipeFamily[]): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();
  for (const recipe of recipes) {
    index.set(recipe.slug, new Set(recipeIngredientIds(recipe)));
  }
  return index;
}

/**
 * Finds recipes matching selected ingredients using strict AND (`"all"`) or best-overlap
 * OR (`"any"`) matching, plus optional closest-match fallback when AND yields zero results.
 */
export function findRecipesByIngredients({
  recipes,
  ingredientIndex,
  selectedIngredientIds,
  selectedTagSlugs = [],
  vertical = "",
  mode = "all",
}: {
  recipes: readonly RecipeFamily[];
  ingredientIndex: ReadonlyMap<string, ReadonlySet<string>>;
  selectedIngredientIds: readonly string[];
  selectedTagSlugs?: readonly string[];
  vertical?: string;
  mode?: IngredientMatchMode;
}): {
  matches: IngredientMatchedRecipe[];
  closestMatches: IngredientMatchedRecipe[];
  baseRecipes: RecipeFamily[];
} {
  const uniqueSelected = [...new Set(selectedIngredientIds.map((id) => id.trim()).filter(Boolean))];
  const uniqueTags = [...new Set(selectedTagSlugs.map((t) => t.trim()).filter(Boolean))];

  const baseRecipes = recipes.filter((recipe) => {
    if (vertical && !recipeMatchesVertical(recipe, vertical)) return false;
    if (uniqueTags.length > 0 && uniqueTags.some((slug) => !recipe.tags.includes(slug))) {
      return false;
    }
    return true;
  });

  if (uniqueSelected.length === 0) {
    return {
      baseRecipes,
      closestMatches: [],
      matches: baseRecipes.map((recipe) => ({
        recipe,
        matchedIngredientIds: [],
        matchedCount: 0,
        selectedCount: 0,
        totalIngredients: ingredientIndex.get(recipe.slug)?.size ?? 0,
      })),
    };
  }

  const scored: IngredientMatchedRecipe[] = [];
  for (const recipe of baseRecipes) {
    const ingSet = ingredientIndex.get(recipe.slug);
    const totalIngredients = ingSet?.size ?? 0;
    const matchedIngredientIds = uniqueSelected.filter((id) => ingSet?.has(id));
    if (matchedIngredientIds.length === 0) continue;
    scored.push({
      recipe,
      matchedIngredientIds,
      matchedCount: matchedIngredientIds.length,
      selectedCount: uniqueSelected.length,
      totalIngredients,
    });
  }

  if (mode === "any") {
    const matches = [...scored].sort((a, b) => {
      if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
      const ratioA = a.matchedCount / Math.max(1, a.totalIngredients);
      const ratioB = b.matchedCount / Math.max(1, b.totalIngredients);
      if (ratioB !== ratioA) return ratioB - ratioA;
      return Number(Boolean(b.recipe.featured)) - Number(Boolean(a.recipe.featured));
    });
    return { matches, closestMatches: [], baseRecipes };
  }

  const exact = scored
    .filter((entry) => entry.matchedCount === uniqueSelected.length)
    .sort((a, b) => {
      if (a.totalIngredients !== b.totalIngredients) return a.totalIngredients - b.totalIngredients;
      return Number(Boolean(b.recipe.featured)) - Number(Boolean(a.recipe.featured));
    });

  const closestMatches =
    exact.length === 0 && uniqueSelected.length >= 2
      ? [...scored]
          .sort((a, b) => {
            if (b.matchedCount !== a.matchedCount) return b.matchedCount - a.matchedCount;
            if (a.totalIngredients !== b.totalIngredients) return a.totalIngredients - b.totalIngredients;
            return Number(Boolean(b.recipe.featured)) - Number(Boolean(a.recipe.featured));
          })
          .slice(0, 6)
      : [];

  return { matches: exact, closestMatches, baseRecipes };
}

/**
 * Builds the searchable, type-filterable ingredient checklist with live co-occurrence counts:
 * each unchecked ingredient shows how many of the currently matched recipes ALSO include it.
 */
export function buildFacetedIngredientList({
  ingredients,
  baseRecipes,
  narrowedRecipes,
  ingredientIndex,
  selectedIngredientIds,
  query = "",
  typeFilter = "",
}: {
  ingredients: readonly Ingredient[];
  baseRecipes: readonly RecipeFamily[];
  narrowedRecipes: readonly RecipeFamily[];
  ingredientIndex: ReadonlyMap<string, ReadonlySet<string>>;
  selectedIngredientIds: readonly string[];
  query?: string;
  typeFilter?: string;
}): FacetedIngredientRow[] {
  const selectedSet = new Set(selectedIngredientIds);
  const totalCounts = new Map<string, number>();
  for (const recipe of baseRecipes) {
    const set = ingredientIndex.get(recipe.slug);
    if (!set) continue;
    for (const id of set) {
      totalCounts.set(id, (totalCounts.get(id) ?? 0) + 1);
    }
  }

  const narrowedCounts = new Map<string, number>();
  for (const recipe of narrowedRecipes) {
    const set = ingredientIndex.get(recipe.slug);
    if (!set) continue;
    for (const id of set) {
      narrowedCounts.set(id, (narrowedCounts.get(id) ?? 0) + 1);
    }
  }

  const q = normalizeFa(query.trim());
  const rows: FacetedIngredientRow[] = [];

  for (const ingredient of ingredients) {
    const totalCount = totalCounts.get(ingredient.id) ?? 0;
    const selected = selectedSet.has(ingredient.id);
    if (totalCount === 0 && !selected) continue;
    if (typeFilter && ingredient.type !== typeFilter) continue;
    if (
      q &&
      ![ingredient.name_fa, ingredient.name_en, ingredient.id].some((v) => normalizeFa(v).includes(q))
    ) {
      continue;
    }

    const compatibleCount =
      selectedSet.size === 0
        ? totalCount
        : selected
          ? narrowedRecipes.length
          : (narrowedCounts.get(ingredient.id) ?? 0);

    rows.push({
      ingredient,
      totalCount,
      compatibleCount,
      selected,
    });
  }

  rows.sort((a, b) => {
    const aActive = a.selected || a.compatibleCount > 0 ? 1 : 0;
    const bActive = b.selected || b.compatibleCount > 0 ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;
    if (a.selected !== b.selected) return Number(b.selected) - Number(a.selected);
    if (b.compatibleCount !== a.compatibleCount) return b.compatibleCount - a.compatibleCount;
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    return a.ingredient.name_fa.localeCompare(b.ingredient.name_fa, "fa");
  });

  return rows;
}

/**
 * Picks the top most-used ingredients across `baseRecipes` for one-click pantry chips.
 */
export function pickPopularIngredients({
  ingredients,
  baseRecipes,
  ingredientIndex,
  limit = 14,
}: {
  ingredients: readonly Ingredient[];
  baseRecipes: readonly RecipeFamily[];
  ingredientIndex: ReadonlyMap<string, ReadonlySet<string>>;
  limit?: number;
}): Array<{ ingredient: Ingredient; count: number }> {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const counts = new Map<string, number>();
  for (const recipe of baseRecipes) {
    const set = ingredientIndex.get(recipe.slug);
    if (!set) continue;
    for (const id of set) {
      if (byId.has(id)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ ingredient: byId.get(id)!, count }))
    .sort((a, b) => b.count - a.count || a.ingredient.name_fa.localeCompare(b.ingredient.name_fa, "fa"))
    .slice(0, limit);
}
