import { describe, expect, it } from "vitest";
import type { RecipeFamily, Variation } from "@/data/types";
import {
  averageRecipeDurationMinutes,
  formatRecipeDifficultyRange,
  formatRecipeDuration,
  recipeDifficultyRange,
} from "./recipe-family-summary";

function variation(hours: number): Variation {
  return {
    id: String(hours), slug: `v-${hours}`, name_fa: "نسخه", name_en: "Version", source: "",
    formula: { target: { pieces: 1, weight_per_piece_g: 100 }, items: [] },
    fermentation: { time_h: hours, temp_c: 22, type: "room" }, steps: [],
  };
}

function recipe(overrides: Partial<RecipeFamily> = {}): RecipeFamily {
  return {
    slug: "recipe", title_fa: "غذا", title_en: "Recipe", vertical: "cooking", category: "",
    difficulty: "easy", prep_min: 45, cook_min: 2, rest_min: 10, description_fa: "", description_en: "",
    story_fa: [], story_en: [], image: "", tags: [], variations: [variation(8), variation(6), variation(48)],
    related_recipe_ids: [], related_article_ids: [], related_product_ids: [], ...overrides,
  };
}

describe("recipe family hero summary", () => {
  it("averages shared work time plus each variation's fermentation time", () => {
    // (45 prep + 2 cook + 10 rest) + average(8h, 6h, 48h) = 1,297 minutes.
    expect(averageRecipeDurationMinutes(recipe())).toBe(1297);
  });

  it("falls back to family time when variations have no usable fermentation duration", () => {
    expect(averageRecipeDurationMinutes(recipe({ variations: [variation(Number.NaN)] }))).toBe(57);
  });

  it("formats Persian and English hour/minute ranges clearly", () => {
    expect(formatRecipeDuration(1297, true)).toBe("۲۱ ساعت و ۳۷ دقیقه");
    expect(formatRecipeDuration(1297, false)).toBe("21 h 37 min");
    expect(formatRecipeDuration(45, true)).toBe("۴۵ دقیقه");
  });

  it("uses the family difficulty for inherited variations and spans explicit overrides", () => {
    const inherited = recipe();
    expect(recipeDifficultyRange(inherited)).toEqual({ min: "easy", max: "easy" });

    const mixed = recipe({
      variations: [
        { ...variation(8), difficulty: "easy" },
        { ...variation(6), difficulty: "professional" },
      ],
    });
    expect(formatRecipeDifficultyRange(mixed, (level) => ({
      easy: "آسان", medium: "متوسط", advanced: "پیشرفته", professional: "حرفه‌ای",
    }[level]))).toBe("آسان – حرفه‌ای");
  });
});
