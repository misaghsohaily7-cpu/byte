import { describe, expect, it } from "vitest";
import type { RecipeFamily, Variation } from "@/data/types";
import {
  availableGuidedModes,
  defaultGuidedMode,
  guidedModeHref,
  guidedScaleFactor,
  isGuidedContentLocked,
  isGuidedModeCompatible,
  scaledWaterAdd,
  shouldRedirectLegacyCook,
  stepDurationSeconds,
} from "./guided-mode";

function variation(overrides: Partial<Variation> = {}): Variation {
  return {
    id: "v1", slug: "classic", name_fa: "اصلی", name_en: "Classic", source: "",
    formula: { target: { pieces: 1, weight_per_piece_g: 1000 }, items: [] },
    fermentation: { time_h: 0, temp_c: 22, type: "room" }, steps: [], measure_mode: "standard",
    ...overrides,
  };
}

function recipe(vertical: string, v = variation(), extras: Partial<RecipeFamily> = {}): RecipeFamily {
  return {
    slug: "recipe", title_fa: "غذا", title_en: "Recipe", vertical, category: "", difficulty: "easy",
    prep_min: 0, cook_min: 0, description_fa: "", description_en: "", story_fa: [], story_en: [], image: "",
    tags: [], variations: [v], related_recipe_ids: [], related_article_ids: [], related_product_ids: [], ...extras,
  };
}

describe("guided mode selection", () => {
  it("maps the six recipe verticals and falls back to Cook", () => {
    expect(["cooking", "health", "bakery", "pastry", "coffee", "drinks", "other"].map(defaultGuidedMode))
      .toEqual(["cook", "cook", "bake", "bake", "brew", "mix", "cook"]);
  });

  it("always allows Cook and a recipe's default, but gates other guides on their own data", () => {
    const plain = variation();
    const cooking = recipe("cooking", plain);
    expect(availableGuidedModes(cooking, plain)).toEqual(["cook"]);

    const bakery = recipe("bakery", plain);
    expect(availableGuidedModes(bakery, plain)).toEqual(["cook", "bake"]);

    const brewVariation = variation({ steps: [{ text_fa: "ریزش", text_en: "Pour", mode_stage: "pour" }] });
    const coffee = recipe("cooking", brewVariation, { brew_params: { temp_c: 92 } });
    expect(isGuidedModeCompatible(coffee, brewVariation, "brew")).toBe(true);
    expect(availableGuidedModes(coffee, brewVariation)).toEqual(["cook", "brew"]);
    expect(isGuidedModeCompatible(recipe("cooking", plain), plain, "brew")).toBe(false);

    const mixVariation = variation({ steps: [{ text_fa: "هم بزن", text_en: "Stir", mode_stage: "stir" }] });
    expect(isGuidedModeCompatible(recipe("cooking", mixVariation, { serve_params: { ice: true } }), mixVariation, "mix")).toBe(true);
  });

  it("recognizes tier-locked family and variation content before showing cook mode", () => {
    const plain = variation();
    const cooking = recipe("cooking", plain);
    expect(isGuidedContentLocked({ ...cooking, content_locked: true }, plain)).toBe(true);
    expect(isGuidedContentLocked(cooking, { ...plain, content_locked: true })).toBe(true);
    expect(isGuidedContentLocked(cooking, plain)).toBe(false);
  });

  it("keeps the chosen mode and variation in the URL", () => {
    expect(guidedModeHref("چای سرد", "نسخه ۱", "brew"))
      .toBe("/recipes/%DA%86%D8%A7%DB%8C%20%D8%B3%D8%B1%D8%AF/brew?variation=%D9%86%D8%B3%D8%AE%D9%87%20%DB%B1&mode=brew");
  });

  it("redirects legacy Cook URLs to the vertical default but respects an explicit Cook choice", () => {
    expect(shouldRedirectLegacyCook("bakery", undefined)).toBe(true);
    expect(shouldRedirectLegacyCook("coffee", "")).toBe(true);
    expect(shouldRedirectLegacyCook("bakery", "cook")).toBe(false);
    expect(shouldRedirectLegacyCook("cooking", undefined)).toBe(false);
  });
});

describe("precise step timing and scaled Brew pours", () => {
  it("prefers duration_seconds and still reads legacy timer_min", () => {
    expect(stepDurationSeconds({ text_fa: "", text_en: "", duration_seconds: 75, timer_min: 2 })).toBe(75);
    expect(stepDurationSeconds({ text_fa: "", text_en: "", timer_min: 2 })).toBe(120);
    expect(stepDurationSeconds({ text_fa: "", text_en: "" })).toBeUndefined();
  });

  it("scales water additions with servings, dough weight and ratio multiplier", () => {
    const formula = { target: { pieces: 2, weight_per_piece_g: 500 }, items: [] };
    expect(guidedScaleFactor(formula, "standard", 4, { servings: 8 })).toBe(2);
    expect(guidedScaleFactor(formula, "bakers", 4, { pieces: 4, weightPerPieceG: 500 })).toBe(2);
    expect(guidedScaleFactor(formula, "ratio", 4, { cups: 3 })).toBe(3);
    expect(scaledWaterAdd({ text_fa: "ریزش", text_en: "Pour", water_add_g: 50 }, 1.5)).toBe(75);
  });
});
