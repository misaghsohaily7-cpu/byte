/**
 * creator-recipes.test.ts (I3) — the pure grid helpers (filter options,
 * vertical filter, load-more window).
 */
import { describe, expect, it } from "vitest";

import { creatorFilterVerticals, filterCreatorRecipes, pageSlice } from "./creator-recipes";

const recipes = [
  { vertical: "cooking", slug: "a" },
  { vertical: "cooking", slug: "b" },
  { vertical: "bakery", slug: "c" },
  { vertical: "cooking", slug: "d" },
];

describe("I3 — creator grid helpers", () => {
  it("6. filter options list only distinct worlds (first-seen order)", () => {
    expect(creatorFilterVerticals(recipes)).toEqual(["cooking", "bakery"]);
    expect(creatorFilterVerticals([])).toEqual([]);
  });

  it("18. filterCreatorRecipes narrows by vertical; 'all' passes everything", () => {
    expect(filterCreatorRecipes(recipes, "all")).toHaveLength(4);
    expect(filterCreatorRecipes(recipes, "cooking").map((r) => r.slug)).toEqual(["a", "b", "d"]);
    expect(filterCreatorRecipes(recipes, "bakery").map((r) => r.slug)).toEqual(["c"]);
    expect(filterCreatorRecipes(recipes, "pastry")).toEqual([]);
  });

  it("20. pageSlice grows the window for 'load more'", () => {
    const many = Array.from({ length: 30 }, (_, i) => i);
    expect(pageSlice(many, 1, 12)).toHaveLength(12);
    expect(pageSlice(many, 2, 12)).toHaveLength(24);
    expect(pageSlice(many, 3, 12)).toHaveLength(30);
    expect(pageSlice(many, 9, 12)).toHaveLength(30); // clamps at the end
  });
});
