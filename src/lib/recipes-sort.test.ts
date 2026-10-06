/**
 * recipes-sort.test.ts — Rail E9 Win 3: the public /recipes sort comparator,
 * including the "null calories always sort last" honesty rule.
 */
import { describe, expect, it } from "vitest";

import { compareRecipes, isRecipeSort, sortRecipes, type SortableRecipe } from "./recipes-sort";

const r = (slug: string, kcal: number | null): { recipe: SortableRecipe; kcalOf: (s: string) => number | null } => {
  const kcalMap = new Map<string, number | null>([[slug, kcal]]);
  return {
    recipe: {
      slug,
      title_fa: slug,
      title_en: slug,
      prep_min: 0,
      cook_min: 0,
      variations: [],
    },
    kcalOf: (s) => kcalMap.get(s) ?? null,
  };
};

const KCAL: Record<string, number | null> = { a: 300, b: 100, c: 200, d: null };
const kcalOf = (slug: string) => KCAL[slug] ?? null;

const recipes: SortableRecipe[] = ["a", "b", "c", "d"].map((slug) => ({
  slug,
  title_fa: slug,
  title_en: slug,
  prep_min: 0,
  cook_min: 0,
  variations: [],
}));

describe("Rail E9 Win 3 — calorie sort", () => {
  it("8. 'calories' orders low → high", () => {
    const out = sortRecipes(recipes, "calories", { isFa: false, kcalOf });
    expect(out.map((x) => x.slug)).toEqual(["b", "c", "a", "d"]);
  });

  it("9. 'calories-desc' orders high → low", () => {
    const out = sortRecipes(recipes, "calories-desc", { isFa: false, kcalOf });
    expect(out.map((x) => x.slug)).toEqual(["a", "c", "b", "d"]);
  });

  it("10. a recipe with no calories always sorts last (both directions)", () => {
    expect(sortRecipes(recipes, "calories", { isFa: false, kcalOf }).at(-1)?.slug).toBe("d");
    expect(sortRecipes(recipes, "calories-desc", { isFa: false, kcalOf }).at(-1)?.slug).toBe("d");
  });

  it("all-unknown calorie lists fall back to alphabetical", () => {
    const unknown = recipes.map((x) => ({ ...x, title_en: x.slug }));
    const none = () => null;
    const out = sortRecipes(unknown, "calories", { isFa: false, kcalOf: none });
    expect(out.map((x) => x.slug)).toEqual(["a", "b", "c", "d"]);
  });

  it("compareRecipes keeps existing sorts intact (time / vars / az)", () => {
    const x: SortableRecipe = { slug: "x", title_fa: "x", title_en: "x", prep_min: 5, cook_min: 5, variations: [1] };
    const y: SortableRecipe = { slug: "y", title_fa: "y", title_en: "y", prep_min: 20, cook_min: 5, variations: [1, 2] };
    const opts = { isFa: false, kcalOf: () => null };
    expect(compareRecipes(x, y, "time", opts)).toBeLessThan(0);
    expect(compareRecipes(x, y, "vars", opts)).toBeGreaterThan(0);
    expect(isRecipeSort("calories")).toBe(true);
    expect(isRecipeSort("bogus")).toBe(false);
  });
});
