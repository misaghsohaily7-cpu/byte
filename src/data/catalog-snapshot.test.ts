import { describe, expect, it } from "vitest";
import { catalogSnapshot } from "./catalog-snapshot";
import type { ContentSnapshot } from "./content-reader";

describe("catalogSnapshot", () => {
  it("omits detail-only recipe data and article bodies without mutating the source", () => {
    const step = { text_fa: "خمیر را ورز بده", text_en: "Knead the dough" };
    const paragraph = { type: "paragraph" as const, text: "Full editorial text" };
    const source = {
      verticals: [],
      ingredients: [],
      tags: [],
      products: [{ slug: "pan", images: ["/front.webp", "/back.webp"], why_chose_fa: "توضیح محصول" }],
      recipes: [{
        slug: "bread",
        story_fa: ["داستان کامل"],
        story_en: ["Full story"],
        nutrition: [{ label: "Calories", amount: "250", unit: "kcal" }],
        tips: [{ text_fa: "نکتهٔ کامل", text_en: "Full tip" }],
        rest_min: 30,
        variations: [{
          slug: "classic",
          steps: [step],
          formula: { target: { pieces: 1, weight_per_piece_g: 500 }, items: [{ ingredient: "flour", bakers_pct: 100 }] },
        }],
      }],
      articles: [{ slug: "guide", body_fa: [paragraph], body_en: [paragraph], takeaways: [{ text_fa: "نکتهٔ کامل", text_en: "Full takeaway" }], reading_minutes_fa: 3, reading_minutes_en: 2 }],
    } as unknown as ContentSnapshot;

    const compact = catalogSnapshot(source);

    expect(compact.recipes[0].variations[0].steps).toEqual([]);
    expect(compact.recipes[0].story_fa).toEqual([]);
    expect(compact.recipes[0].story_en).toEqual([]);
    expect(compact.recipes[0].nutrition).toBeUndefined();
    expect(compact.recipes[0].tips).toBeUndefined();
    expect(compact.recipes[0].rest_min).toBe(30);
    expect(compact.recipes[0].variations[0].formula.items[0].ingredient).toBe("flour");
    expect(compact.articles[0].body_fa).toEqual([]);
    expect(compact.articles[0].body_en).toEqual([]);
    expect(compact.articles[0].reading_minutes_fa).toBe(3);
    expect(compact.articles[0].takeaways).toBeUndefined();
    expect(compact.products[0].images).toBeUndefined();
    expect(compact.products[0].why_chose_fa).toBeUndefined();
    expect(source.recipes[0].variations[0].steps).toEqual([step]);
    expect(source.recipes[0].story_fa).toEqual(["داستان کامل"]);
    expect(source.recipes[0].nutrition).toHaveLength(1);
    expect(source.articles[0].body_fa).toEqual([paragraph]);
    expect(source.articles[0].takeaways).toHaveLength(1);
    expect(source.products[0].images).toHaveLength(2);
  });
});
