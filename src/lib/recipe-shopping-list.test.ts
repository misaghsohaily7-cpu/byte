import { describe, expect, it } from "vitest";
import { formatShoppingListText } from "./recipe-shopping-list";

describe("formatShoppingListText", () => {
  it("keeps only unchecked ingredients with localized header and URL in Persian", () => {
    const result = formatShoppingListText({
      recipeTitle: "نان بربری",
      variationName: "تخمیر سرد",
      isFa: true,
      url: "https://byte.food/recipes/barbari/cold",
      items: [
        { name: "آرد سفید", amount: "۵۰۰ گرم", checked: true },
        { name: "مخمر فوری", amount: "۵ گرم", checked: false },
        { name: "نمک", amount: "۱۰ گرم", checked: false },
      ],
    });

    expect(result.allChecked).toBe(false);
    expect(result.remainingCount).toBe(2);
    expect(result.text).toContain("لیست خرید — نان بربری (تخمیر سرد)");
    expect(result.text).not.toContain("آرد سفید");
    expect(result.text).toContain("• مخمر فوری: ۵ گرم");
    expect(result.text).toContain("• نمک: ۱۰ گرم");
    expect(result.text).toContain("از بایت: https://byte.food/recipes/barbari/cold");
  });

  it("formats English shopping list cleanly", () => {
    const result = formatShoppingListText({
      recipeTitle: "Sourdough",
      variationName: "Classic",
      isFa: false,
      items: [{ name: "Bread flour", amount: "500 g", checked: false }],
    });

    expect(result.allChecked).toBe(false);
    expect(result.remainingCount).toBe(1);
    expect(result.text).toBe("Shopping List — Sourdough (Classic)\n• Bread flour: 500 g");
  });

  it("reports allChecked when every ingredient is already checked", () => {
    const result = formatShoppingListText({
      recipeTitle: "Sourdough",
      variationName: "Classic",
      isFa: false,
      items: [
        { name: "Flour", amount: "500 g", checked: true },
        { name: "Water", amount: "350 g", checked: true },
      ],
    });

    expect(result.allChecked).toBe(true);
    expect(result.remainingCount).toBe(0);
    expect(result.text).toBe("");
  });
});
