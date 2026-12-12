import { describe, expect, it } from "vitest";
import type { Ingredient, RecipeFamily } from "@/data/types";
import {
  buildFacetedIngredientList,
  buildRecipeIngredientIndex,
  findRecipesByIngredients,
  pickPopularIngredients,
} from "./ingredient-finder";

const sampleIngredients: Ingredient[] = [
  { id: "chicken", name_fa: "سینه مرغ", name_en: "Chicken Breast", type: "additive" },
  { id: "tomato", name_fa: "گوجه‌فرنگی", name_en: "Tomato", type: "additive" },
  { id: "garlic", name_fa: "سیر", name_en: "Garlic", type: "additive" },
  { id: "rice", name_fa: "برنج", name_en: "Rice", type: "flour" },
  { id: "chocolate", name_fa: "شکلات", name_en: "Chocolate", type: "additive" },
  { id: "unused", name_fa: "ماده بلااستفاده", name_en: "Unused Item", type: "salt" },
];

function makeRecipe(
  slug: string,
  titleFa: string,
  ingredientIds: string[],
  opts: { vertical?: string; tags?: string[]; featured?: boolean } = {},
): RecipeFamily {
  return {
    slug,
    title_fa: titleFa,
    title_en: slug,
    vertical: (opts.vertical ?? "cooking") as RecipeFamily["vertical"],
    category: "main",
    difficulty: "easy",
    prep_min: 10,
    cook_min: 20,
    description_fa: "",
    description_en: "",
    story_fa: [],
    story_en: [],
    image: "",
    tags: opts.tags ?? [],
    featured: opts.featured ?? false,
    related_recipe_ids: [],
    related_article_ids: [],
    related_product_ids: [],
    variations: [
      {
        id: `${slug}-v1`,
        slug: "classic",
        name_fa: "کلاسیک",
        name_en: "Classic",
        source: "BYTE",
        formula: {
          mode: "standard",
          items: ingredientIds.map((ingredient) => ({
            ingredient,
            bakers_pct: 100,
          })),
        },
        steps: [],
      },
    ],
  } as unknown as RecipeFamily;
}

const sampleRecipes: RecipeFamily[] = [
  makeRecipe("chicken-tomato", "مرغ و گوجه", ["chicken", "tomato", "garlic"], { featured: true }),
  makeRecipe("chicken-rice", "زرشک‌پلو با مرغ", ["chicken", "rice"]),
  makeRecipe("tomato-garlic-pasta", "پاستا گوجه و سیر", ["tomato", "garlic"]),
  makeRecipe("chocolate-cake", "کیک شکلاتی", ["chocolate"], { vertical: "pastry" }),
];

describe("Ingredient Finder Engine", () => {
  const index = buildRecipeIngredientIndex(sampleRecipes);

  it("filters strictly with AND intersection as the user checks multiple ingredients", () => {
    const onlyChicken = findRecipesByIngredients({
      recipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: ["chicken"],
    });
    expect(onlyChicken.matches.map((m) => m.recipe.slug).sort()).toEqual([
      "chicken-rice",
      "chicken-tomato",
    ]);

    const chickenAndTomato = findRecipesByIngredients({
      recipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: ["chicken", "tomato"],
    });
    expect(chickenAndTomato.matches.map((m) => m.recipe.slug)).toEqual(["chicken-tomato"]);
    expect(chickenAndTomato.closestMatches).toEqual([]);
  });

  it("returns live co-occurrence counts for remaining ingredients and dims incompatible ones", () => {
    const { baseRecipes, matches } = findRecipesByIngredients({
      recipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: ["chicken"],
    });

    const facets = buildFacetedIngredientList({
      ingredients: sampleIngredients,
      baseRecipes,
      narrowedRecipes: matches.map((m) => m.recipe),
      ingredientIndex: index,
      selectedIngredientIds: ["chicken"],
    });

    // Unused item is excluded unless selected
    expect(facets.some((f) => f.ingredient.id === "unused")).toBe(false);

    const byId = new Map(facets.map((f) => [f.ingredient.id, f]));
    expect(byId.get("chicken")?.selected).toBe(true);
    expect(byId.get("chicken")?.compatibleCount).toBe(2);
    expect(byId.get("tomato")?.compatibleCount).toBe(1);
    expect(byId.get("rice")?.compatibleCount).toBe(1);
    expect(byId.get("chocolate")?.compatibleCount).toBe(0);
  });

  it("provides closest-match fallback when strict AND finds 0 exact recipes", () => {
    const result = findRecipesByIngredients({
      recipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: ["chicken", "chocolate"],
      mode: "all",
    });

    expect(result.matches).toEqual([]);
    expect(result.closestMatches.length).toBe(3);
    expect(result.closestMatches.every((m) => m.matchedCount === 1)).toBe(true);
  });

  it("supports best-overlap ANY mode ranking highest overlap first", () => {
    const result = findRecipesByIngredients({
      recipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: ["chicken", "tomato", "garlic"],
      mode: "any",
    });

    expect(result.matches.map((m) => m.recipe.slug)).toEqual([
      "chicken-tomato",
      "tomato-garlic-pasta",
      "chicken-rice",
    ]);
    expect(result.matches[0].matchedCount).toBe(3);
    expect(result.matches[1].matchedCount).toBe(2);
    expect(result.matches[2].matchedCount).toBe(1);
  });

  it("filters ingredient checklist via Persian and English search normalization and type filter", () => {
    const normalized = buildFacetedIngredientList({
      ingredients: sampleIngredients,
      baseRecipes: sampleRecipes,
      narrowedRecipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: [],
      query: "گوجه",
    });
    expect(normalized.map((r) => r.ingredient.id)).toEqual(["tomato"]);

    const flours = buildFacetedIngredientList({
      ingredients: sampleIngredients,
      baseRecipes: sampleRecipes,
      narrowedRecipes: sampleRecipes,
      ingredientIndex: index,
      selectedIngredientIds: [],
      typeFilter: "flour",
    });
    expect(flours.map((r) => r.ingredient.id)).toEqual(["rice"]);
  });

  it("picks popular staples sorted by recipe usage count", () => {
    const popular = pickPopularIngredients({
      ingredients: sampleIngredients,
      baseRecipes: sampleRecipes,
      ingredientIndex: index,
      limit: 3,
    });
    expect(popular.map((p) => p.count)).toEqual([2, 2, 2]);
  });
});
