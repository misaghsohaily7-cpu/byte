import { describe, expect, it } from "vitest";
import { isRecipePublished, recipePublishBlockers, type PublishGateRecipe } from "./recipe-publish-gate";

const recipe = (measureMode: string): PublishGateRecipe => ({
  titleFa: "عنوان",
  titleEn: "Recipe",
  servings: 4,
  variations: [{
    measureMode,
    targetPieces: 4,
    targetWeightPerPieceG: 250,
    formula: [{ bakersPct: 100, isFlour: measureMode === "bakers", unit: "g" }],
    steps: [{ text_fa: "آماده کنید", text_en: "Prepare" }],
  }],
});

describe("recipePublishBlockers", () => {
  it.each(["bakers", "standard", "ratio"])("accepts complete %s recipes", (mode) => {
    expect(recipePublishBlockers(recipe(mode))).toEqual([]);
  });

  it("blocks incomplete persisted content and reports missing titles", () => {
    const incomplete = recipe("standard");
    incomplete.titleFa = " ";
    incomplete.variations[0].formula = [];
    incomplete.variations[0].steps = [{ text_fa: "مرحله ناقص" }];
    expect(recipePublishBlockers(incomplete)).toEqual(["titleFa", "completeVariation"]);
  });

  it("requires flour only in bakers mode and servings in standard mode", () => {
    const soup = recipe("standard");
    soup.variations[0].formula = [{ bakersPct: 100, unit: "g" }];
    expect(recipePublishBlockers(soup)).toEqual([]);
    soup.servings = 0;
    expect(recipePublishBlockers(soup)).toEqual(["completeVariation"]);
    expect(recipePublishBlockers(recipe("bakers"))).toEqual([]);
    const noFlour = recipe("bakers");
    noFlour.variations[0].formula = [{ bakersPct: 100, isFlour: false }];
    expect(recipePublishBlockers(noFlour)).toEqual(["completeVariation"]);
  });
});

describe("isRecipePublished locale truth table", () => {
  it.each([
    ["draft", "draft", false],
    ["published", "draft", true],
    ["draft", "published", true],
    ["published", "published", true],
  ] as const)("%s + %s → %s", (fa, en, expected) => {
    expect(isRecipePublished(fa, en)).toBe(expected);
  });
});
