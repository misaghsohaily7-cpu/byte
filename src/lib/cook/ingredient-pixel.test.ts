import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { IngredientPixelIcon } from "@/components/cook/ingredient-pixel-icon";
import {
  INGREDIENT_PIXEL_IDS,
  matchStepIngredients,
  resolveIngredientPixel,
  type IngredientPixelId,
} from "@/lib/cook/ingredient-pixel";

describe("Cook Mode pixel ingredient icons & smart step matching", () => {
  it("maps Persian & English ingredients and type fallbacks into 24 crisp pixel archetypes", () => {
    const cases: Array<{
      input: Parameters<typeof resolveIngredientPixel>[0];
      expected: IngredientPixelId;
    }> = [
      { input: { name_fa: "آرد نان قوی", type: "flour" }, expected: "flour" },
      { input: { name_en: "Warm filtered water", type: "water" }, expected: "water" },
      { input: { name_fa: "شیر پرچرب" }, expected: "milk" },
      { input: { name_fa: "کره نرم" }, expected: "butter" },
      { input: { name_en: "Extra virgin olive oil" }, expected: "oil" },
      { input: { name_fa: "تخم‌مرغ" }, expected: "egg" },
      { input: { name_fa: "نمک دریا", type: "salt" }, expected: "salt" },
      { input: { name_en: "Honey syrup" }, expected: "sugar" },
      { input: { name_fa: "مخمر فوری", type: "leaven" }, expected: "yeast" },
      { input: { name_fa: "زردچوبه و فلفل سیاه" }, expected: "spice" },
      { input: { name_fa: "ریحان تازه" }, expected: "herb" },
      { input: { name_fa: "پیاز قرمز نگینی" }, expected: "onion" },
      { input: { name_fa: "سیر تازه" }, expected: "garlic" },
      { input: { name_en: "San Marzano tomato" }, expected: "tomato" },
      { input: { name_fa: "قارچ و هویج" }, expected: "veg" },
      { input: { name_fa: "سیب‌زمینی و فلفل دلمه‌ای" }, expected: "veg" },
      { input: { name_fa: "گوشت راسته" }, expected: "meat" },
      { input: { name_fa: "سینه مرغ" }, expected: "chicken" },
      { input: { name_en: "Fresh salmon fillet" }, expected: "seafood" },
      { input: { name_fa: "پنیر موزارلا" }, expected: "cheese" },
      { input: { name_fa: "برنج ایرانی" }, expected: "grain" },
      { input: { name_fa: "دانه قهوه اسپرسو" }, expected: "coffee" },
      { input: { name_fa: "شکلات تلخ" }, expected: "cocoa" },
      { input: { name_fa: "آب لیمو تازه" }, expected: "fruit" },
      { input: { name_fa: "گردو و پسته" }, expected: "nut" },
      { input: { id: "unknown-fat", type: "fat" }, expected: "butter" },
    ];

    for (const item of cases) {
      expect(resolveIngredientPixel(item.input)).toBe(item.expected);
    }
  });

  it("renders all 24 pixel ingredient SVG icons cleanly in SSR", () => {
    expect(INGREDIENT_PIXEL_IDS).toHaveLength(24);
    for (const id of INGREDIENT_PIXEL_IDS) {
      const html = renderToString(createElement(IngredientPixelIcon, { iconId: id }));
      expect(html).toContain('viewBox="0 0 16 16"');
      expect(html).toContain('shape-rendering="crispEdges"');
    }
  });

  it("matches only the relevant recipe ingredients mentioned in a cooking step", () => {
    const formulaRows = [
      { index: 0, id: "flour", name_fa: "آرد گندم", name_en: "Bread flour", type: "flour" },
      { index: 1, id: "onion", name_fa: "پیاز", name_en: "Onion", type: "additive" },
      { index: 2, id: "garlic", name_fa: "سیر", name_en: "Garlic", type: "additive" },
      { index: 3, id: "butter", name_fa: "کره", name_en: "Butter", type: "fat" },
      { index: 4, id: "sugar", name_fa: "شکر", name_en: "Sugar", type: "additive" },
    ];

    const matched = matchStepIngredients(
      {
        text_fa: "پیاز و سیر خردشده را با کره روی حرارت ملایم تفت دهید.",
        text_en: "Sauté the onion and garlic in butter over low heat.",
      },
      formulaRows,
    );

    expect(matched).toEqual([1, 2, 3]);
  });
});
