import { describe, expect, it } from "vitest";
import {
  buildArticleJsonLd,
  buildItemListJsonLd,
  buildRecipeJsonLd,
  buildWebSiteJsonLd,
  type RecipeLdFamily,
  type RecipeLdVariation,
} from "./jsonld";
import {
  validateArticle,
  validateItemList,
  validateRecipe,
  validateWebSite,
} from "./validate";

const BASE = "https://byte.food";

/* A builder output this suite shares — validators must accept what the
   builders emit (round-trip consistency is the contract). */
const family: RecipeLdFamily = {
  slug: "napoletana-pizza",
  title_fa: "پیتزای ناپولیتانا",
  title_en: "Neapolitan Pizza",
  description_fa: "تخمیر بلند",
  description_en: "Long fermentation",
  image: "/img/recipes/pizza.jpg", // raster → three optimizer URLs
  authorName: null,
  datePublished: "2026-05-01T09:00:00.000Z",
  dateModified: "2026-06-15T12:30:00.000Z",
  prep_min: 45,
  cook_min: 2,
  rest_min: 120,
  servings: 4,
  verticalNameEn: "Cooking",
  tags: [
    { name_fa: "ایتالیایی", name_en: "italian", group: "heritage" },
    { name_fa: "گلوتن", name_en: "gluten", group: "allergen" },
  ],
  nutrition: { calories: 2500, carbs_g: 300, protein_g: 90, fat_g: 60 },
};
const variation: RecipeLdVariation = {
  slug: "tradizionale",
  name_fa: "سنتی",
  name_en: "Tradizionale",
  formula: {
    target: { pieces: 6, weight_per_piece_g: 250 },
    items: [{ name_fa: "آرد", name_en: "farina 00", bakers_pct: 100 }],
  },
  steps: [{ text_fa: "گام ۱: آب و نمک را حل کنید.", text_en: "Step 1: dissolve the salt." }],
};
const recipeLd = buildRecipeJsonLd({ family, variation, lang: "en", baseUrl: BASE });

describe("validateRecipe — accepts honest builder output", () => {
  it("round-trips EN + FA payloads from buildRecipeJsonLd", () => {
    expect(validateRecipe(recipeLd).valid).toBe(true);
    const fa = buildRecipeJsonLd({ family, variation, lang: "fa", baseUrl: BASE });
    expect(validateRecipe(fa).valid).toBe(true);
  });

  it("accepts a cuisine that IS a heritage name", () => {
    expect(validateRecipe(recipeLd, { heritageNames: ["Italian", "ایتالیایی"] }).valid).toBe(true);
  });
});

describe("validateRecipe — rejects broken payloads", () => {
  it("missing required fields", () => {
    const r = validateRecipe({ ...recipeLd, name: "" });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/name/);
    expect(validateRecipe({ ...recipeLd, recipeIngredient: [] }).valid).toBe(false);
    expect(validateRecipe({ ...recipeLd, recipeInstructions: [] }).valid).toBe(false);
  });

  it("image must be non-empty; tiny ImageObjects break the 50k floor", () => {
    expect(validateRecipe({ ...recipeLd, image: [] }).valid).toBe(false);
    const small = validateRecipe({ ...recipeLd, image: [{ "@type": "ImageObject", url: "https://x/i.jpg", width: 100, height: 100 }] });
    expect(small.valid).toBe(false);
    expect(small.errors.join(" ")).toMatch(/50000|pixel|floor/i);
    // a big ImageObject passes the floor
    expect(
      validateRecipe({ ...recipeLd, image: [{ "@type": "ImageObject", url: "https://x/i.jpg", width: 800, height: 600 }] }).valid,
    ).toBe(true);
  });

  it("non-ISO durations rejected (hygiene for future hand-written LD)", () => {
    const r = validateRecipe({ ...recipeLd, prepTime: "45 minutes" });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/prepTime/);
  });

  it("ZERO TOLERANCE: fabricated aggregateRating/reviewCount rejected anywhere", () => {
    const rating = { ...recipeLd, aggregateRating: { "@type": "AggregateRating", ratingValue: "5", reviewCount: "9999" } };
    const r = validateRecipe(rating);
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/fabricated/);
    // nested deep in an image subtree it is STILL caught
    const nested = { ...recipeLd, image: [{ url: "https://x", meta: { reviewCount: 3 } }] };
    expect(validateRecipe(nested).valid).toBe(false);
  });

  it("keywords duplicating category/cuisine rejected", () => {
    const r = validateRecipe({ ...recipeLd, keywords: "gluten, cooking, italian" });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/duplicate/i);
  });

  it("cuisine outside the heritage list rejected when context given", () => {
    const r = validateRecipe({ ...recipeLd, recipeCuisine: "Fusion" }, { heritageNames: ["italian", "ایتالیایی"] });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/heritage/);
    // omitted cuisine is always fine
    const { recipeCuisine: _drop, ...noCuisine } = recipeLd;
    expect(validateRecipe(noCuisine, { heritageNames: ["italian"] }).valid).toBe(true);
  });

  it("nutrition must be numeric-unit values when present", () => {
    expect(validateRecipe({ ...recipeLd, nutrition: null }).valid).toBe(true);
    const r = validateRecipe({ ...recipeLd, nutrition: { "@type": "NutritionInformation", calorie: "lots" } });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/calorie/);
  });
});

describe("validateArticle", () => {
  const articleLd = buildArticleJsonLd({
    article: {
      slug: "what-is-hydration",
      title_fa: "هیدراتاسیون چیست؟",
      title_en: "What is hydration?",
      excerpt_fa: "آب نسبت به آرد",
      excerpt_en: "Water relative to flour",
      cover: "/img/hydration.svg",
      datePublished: "2025-11-02",
      dateModified: "2026-01-01T00:00:00.000Z",
      author: null,
      tags: [],
    },
    lang: "en",
    baseUrl: BASE,
  });

  it("accepts the builder output", () => {
    expect(validateArticle(articleLd).valid).toBe(true);
  });

  it("rejects missing headline / author / datePublished", () => {
    expect(validateArticle({ ...articleLd, headline: "" }).valid).toBe(false);
    expect(validateArticle({ ...articleLd, author: undefined }).valid).toBe(false);
    expect(validateArticle({ ...articleLd, datePublished: "2 نوامبر" }).valid).toBe(false);
  });

  it("rejects fabricated engagement", () => {
    const r = validateArticle({
      ...articleLd,
      aggregateRating: { "@type": "AggregateRating", ratingValue: "4.9", reviewCount: "120" },
    });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/fabricated/);
  });
});

describe("validateItemList", () => {
  const ld = buildItemListJsonLd(
    [
      { name: "Pizza", url: "/recipes/napoletana-pizza", image: "/img/a.svg" },
      { name: "Focaccia", url: "/recipes/focaccia" },
    ],
    BASE,
    { name: "BYTE — Recipes" },
  )!;

  it("accepts the builder output (absolute urls, dense positions)", () => {
    expect(validateItemList(ld).valid).toBe(true);
  });

  it("rejects non-ascending / duplicate positions", () => {
    const bad = {
      ...ld,
      itemListElement: [
        { "@type": "ListItem", position: 2, name: "b", url: "https://byte.food/b" },
        { "@type": "ListItem", position: 2, name: "c", url: "https://byte.food/c" },
      ],
      numberOfItems: 2,
    };
    const r = validateItemList(bad);
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/sequential/);
  });

  it("rejects relative urls and empty lists", () => {
    const r = validateItemList({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: "x", url: "/recipes/x" }],
    });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/absolute/);
    expect(validateItemList({ "@context": "https://schema.org", "@type": "ItemList", itemListElement: [] }).valid).toBe(false);
  });

  it("explicit positions may skip numbers but never go backwards", () => {
    const sparse = buildItemListJsonLd(
      [
        { name: "A", url: "/a", position: 3 },
        { name: "B", url: "/b", position: 9 },
      ],
      BASE,
    )!;
    expect(validateItemList(sparse).valid).toBe(true);
  });
});

describe("validateWebSite", () => {
  it("accepts the builder output", () => {
    expect(validateWebSite(buildWebSiteJsonLd(BASE)).valid).toBe(true);
  });

  it("rejects a broken query-input contract or missing placeholder", () => {
    const ws = buildWebSiteJsonLd(BASE);
    const action = (ws.potentialAction ?? {}) as Record<string, unknown>;
    const badInput = { ...ws, potentialAction: { ...action, "query-input": "optional name=q" } };
    expect(validateWebSite(badInput).valid).toBe(false);
    const badTemplate = {
      ...ws,
      potentialAction: {
        ...action,
        target: { "@type": "EntryPoint", urlTemplate: "https://byte.food/search?q=" },
      },
    };
    expect(validateWebSite(badTemplate).valid).toBe(false);
    expect(validateWebSite({ ...ws, potentialAction: undefined }).valid).toBe(false);
  });
});
