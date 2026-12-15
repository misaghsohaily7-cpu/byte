import { describe, expect, it } from "vitest";
import {
  DEFAULT_NUTRITION_POLICY,
  getRecipeCalorieSetting,
  isHealthRecipe,
  parseNutritionPolicy,
  resolveCalorieGate,
  type NutritionPolicy,
} from "./nutrition-policy-shared";

describe("nutrition-policy", () => {
  it("keeps non-health recipes hidden even for pro viewers and regardless of overrides", () => {
    const policy: NutritionPolicy = {
      defaultHealthAccess: "free",
      recipeOverrides: { "sourdough-boule": "free" },
    };
    expect(isHealthRecipe("bakery", [])).toBe(false);
    expect(
      resolveCalorieGate({
        slug: "sourdough-boule",
        verticalId: "bakery",
        secondaryVerticalIds: ["cooking"],
        viewerAccessLevel: "pro",
        policy,
      }),
    ).toBe("hidden");
  });

  it("recognizes secondary vertical 'health' as eligible", () => {
    expect(isHealthRecipe("cooking", ["health"])).toBe(true);
    expect(
      resolveCalorieGate({
        slug: "grilled-salmon-bowl",
        verticalId: "cooking",
        secondaryVerticalIds: ["health"],
        viewerAccessLevel: "public",
        policy: DEFAULT_NUTRITION_POLICY,
      }),
    ).toBe("locked-pro");
  });

  it("defaults Health recipes to pro-only (locked-pro for public and club, visible for pro)", () => {
    expect(
      resolveCalorieGate({
        slug: "lentil-salad",
        verticalId: "health",
        viewerAccessLevel: "public",
        policy: DEFAULT_NUTRITION_POLICY,
      }),
    ).toBe("locked-pro");

    expect(
      resolveCalorieGate({
        slug: "lentil-salad",
        verticalId: "health",
        viewerAccessLevel: "club",
        policy: DEFAULT_NUTRITION_POLICY,
      }),
    ).toBe("locked-pro");

    expect(
      resolveCalorieGate({
        slug: "lentil-salad",
        verticalId: "health",
        viewerAccessLevel: "pro",
        policy: DEFAULT_NUTRITION_POLICY,
      }),
    ).toBe("visible");
  });

  it("respects per-recipe free and hidden overrides", () => {
    const policy: NutritionPolicy = {
      defaultHealthAccess: "pro",
      recipeOverrides: {
        "free-salad": "free",
        "hidden-smoothie": "hidden",
      },
    };

    expect(
      resolveCalorieGate({
        slug: "free-salad",
        verticalId: "health",
        viewerAccessLevel: "public",
        policy,
      }),
    ).toBe("visible");

    expect(
      resolveCalorieGate({
        slug: "hidden-smoothie",
        verticalId: "health",
        viewerAccessLevel: "pro",
        policy,
      }),
    ).toBe("hidden");

    expect(getRecipeCalorieSetting("free-salad", policy)).toBe("free");
    expect(getRecipeCalorieSetting("other-recipe", policy)).toBe("default");
  });

  it("parses invalid JSON gracefully into defaults", () => {
    expect(parseNutritionPolicy("{bad-json")).toEqual(DEFAULT_NUTRITION_POLICY);
    expect(parseNutritionPolicy({ defaultHealthAccess: "free", recipeOverrides: { a: "free" } })).toEqual({
      defaultHealthAccess: "free",
      recipeOverrides: { a: "free" },
    });
  });
});
