import { describe, expect, it } from "vitest";
import type { Article, Product, RecipeFamily, Tag } from "@/data/types";
import {
  suggestArticlesForArticle,
  suggestArticlesForRecipe,
  suggestContentForTool,
  suggestProductsForContent,
  suggestRecipesForArticle,
  suggestRecipesForRecipe,
  suggestRelatedTags,
  suggestToolsForContext,
} from "./content-graph";

const bakeryRecipe = {
  slug: "barbari-bread",
  title_fa: "نان بربری",
  title_en: "Barbari",
  vertical: "bakery",
  tags: ["bread", "fermentation"],
  featured: true,
  related_article_ids: ["explicit-note"],
  related_recipe_ids: [],
  related_product_ids: [],
  related_tool_ids: ["pizza-dough"],
  variations: [
    {
      id: "v1",
      slug: "classic",
      name_fa: "کلاسیک",
      name_en: "Classic",
      related_tool_ids: ["bread-scaler"],
    },
  ],
} as unknown as RecipeFamily;

const unrelatedRecipe = {
  slug: "iced-latte",
  title_fa: "آیس لاته",
  title_en: "Iced Latte",
  vertical: "coffee",
  tags: ["espresso"],
  featured: false,
  related_article_ids: [],
  related_recipe_ids: [],
  related_product_ids: [],
  related_tool_ids: [],
  variations: [],
} as unknown as RecipeFamily;

const articles: Article[] = [
  {
    id: "a1",
    slug: "explicit-note",
    title_fa: "یادداشت اختصاصی",
    title_en: "Explicit Note",
    vertical: "bakery",
    publish_date: "2026-10-01",
    tags: [],
    related_recipe_ids: [],
    related_tool_ids: [],
  } as unknown as Article,
  {
    id: "a2",
    slug: "ferment-guide",
    title_fa: "راهنمای تخمیر",
    title_en: "Ferment Guide",
    vertical: "bakery",
    publish_date: "2026-11-01",
    tags: ["bread", "fermentation"],
    related_recipe_ids: [],
    related_tool_ids: ["bread-scaler"],
  } as unknown as Article,
];

describe("Cross-content suggestion graph", () => {
  it("prioritizes explicit tool picks then fills from vertical fallbacks without duplicates", () => {
    const tools = suggestToolsForContext({
      explicitToolSlugs: ["bread-scaler"],
      fallbackToolSlugs: ["bread-scaler", "pizza-dough"],
      vertical: "bakery",
      max: 3,
    });
    expect(tools.map((t) => t.slug)).toEqual([
      "bread-scaler",
      "pizza-dough",
      "hydration-adjuster",
    ]);
  });

  it("suggests explicit articles first and supplements via tag/vertical similarity", () => {
    const suggested = suggestArticlesForRecipe({
      recipe: bakeryRecipe,
      allArticles: articles,
      max: 3,
    });
    expect(suggested.map((a) => a.slug)).toEqual(["explicit-note", "ferment-guide"]);
  });

  it("suggests recipes for an article via tag/vertical overlap even without manual links", () => {
    const suggested = suggestRecipesForArticle({
      article: articles[1],
      allRecipes: [unrelatedRecipe, bakeryRecipe],
      max: 3,
    });
    expect(suggested.map((r) => r.slug)).toEqual(["barbari-bread"]);
  });

  it("suggests related articles and news for an article excluding self", () => {
    const newsItem = {
      id: "n1",
      slug: "wheat-harvest-news",
      title_fa: "خبر گندم",
      title_en: "Wheat News",
      vertical: "bakery",
      publish_date: "2026-12-01",
      tags: ["news", "bread"],
      related_article_ids: ["explicit-note"],
      related_recipe_ids: [],
      related_tool_ids: [],
    } as unknown as Article;

    const suggested = suggestArticlesForArticle({
      article: newsItem,
      allArticles: [...articles, newsItem],
      max: 3,
    });
    expect(suggested.map((a) => a.slug)).toEqual(["explicit-note", "ferment-guide"]);
  });

  it("resolves recipes, articles, and playlists connected to a calculator tool", () => {
    const related = suggestContentForTool({
      toolSlug: "bread-scaler",
      toolVertical: "bakery",
      allRecipes: [unrelatedRecipe, bakeryRecipe],
      allArticles: articles,
      allPlaylists: [
        {
          id: "pl-1",
          slug: "bread-fundamentals",
          titleFa: "مبانی نان",
          titleEn: "Bread Fundamentals",
          descriptionFa: null,
          descriptionEn: null,
          kind: "recipe",
          layout: "ordered",
          coverImage: null,
          coverAltFa: null,
          coverAltEn: null,
          metaTitleFa: null,
          metaTitleEn: null,
          metaDescriptionFa: null,
          metaDescriptionEn: null,
          socialImage: null,
          placements: [],
          relatedToolIds: ["bread-scaler"],
          recipeCount: 2,
          articleCount: 1,
          productCount: 0,
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      max: 3,
    });
    expect(related.recipes.map((r) => r.slug)).toEqual(["barbari-bread"]);
    expect(related.articles[0].slug).toBe("ferment-guide");
    expect(related.playlists.map((p) => p.slug)).toEqual(["bread-fundamentals"]);
  });

  it("suggests related recipes for a recipe (explicit first, then tag/vertical match, excluding self)", () => {
    const sangakRecipe = {
      ...bakeryRecipe,
      slug: "sangak-bread",
      title_fa: "نان سنگک",
      title_en: "Sangak",
      tags: ["bread"],
      featured: false,
      related_recipe_ids: [],
    } as unknown as RecipeFamily;

    const target = {
      ...bakeryRecipe,
      related_recipe_ids: ["iced-latte"],
    } as unknown as RecipeFamily;

    const suggested = suggestRecipesForRecipe({
      recipe: target,
      allRecipes: [target, sangakRecipe, unrelatedRecipe],
      max: 3,
    });
    expect(suggested.map((r) => r.slug)).toEqual(["iced-latte", "sangak-bread"]);
  });

  it("suggests published products by explicit picks and shared meaningful tags while ignoring news-only overlap", () => {
    const products = [
      {
        slug: "explicit-peel",
        name_fa: "پارو",
        name_en: "Peel",
        blurb_fa: "",
        blurb_en: "",
        in_stock: true,
        vertical: "bakery",
        tags: [],
        published: true,
        related_recipe_ids: [],
        related_article_ids: [],
        related_product_ids: [],
      },
      {
        slug: "bread-lame",
        name_fa: "تیغ نانوایی",
        name_en: "Bread Lame",
        blurb_fa: "",
        blurb_en: "",
        in_stock: true,
        vertical: "bakery",
        tags: ["bread", "fermentation"],
        published: true,
        related_recipe_ids: [],
        related_article_ids: [],
        related_product_ids: [],
      },
      {
        slug: "news-newsletter",
        name_fa: "خبرنامه",
        name_en: "Zine",
        blurb_fa: "",
        blurb_en: "",
        in_stock: true,
        vertical: "bakery",
        tags: ["news"],
        published: true,
        related_recipe_ids: [],
        related_article_ids: [],
        related_product_ids: [],
      },
      {
        slug: "draft-flour",
        name_fa: "آرد پیش‌نویس",
        name_en: "Draft Flour",
        blurb_fa: "",
        blurb_en: "",
        in_stock: true,
        vertical: "bakery",
        tags: ["bread"],
        published: false,
        related_recipe_ids: [],
        related_article_ids: [],
        related_product_ids: [],
      },
    ] as unknown as Product[];

    const matched = suggestProductsForContent({
      explicitProductSlugs: ["explicit-peel"],
      tags: ["news", "bread"],
      vertical: "bakery",
      allProducts: products,
      max: 3,
    });
    expect(matched.map((p) => p.slug)).toEqual(["explicit-peel", "bread-lame"]);

    const newsOnly = suggestProductsForContent({
      tags: ["news"],
      vertical: "bakery",
      allProducts: products,
      max: 3,
    });
    expect(newsOnly).toEqual([]);
  });

  it("ranks co-occurring related tags across recipes, articles, and published products", () => {
    const allTags: Tag[] = [
      { id: "bread", slug: "bread", name_fa: "نان", name_en: "Bread", group: "topic" },
      { id: "fermentation", slug: "fermentation", name_fa: "تخمیر", name_en: "Fermentation", group: "technique" },
      { id: "flour", slug: "flour", name_fa: "آرد", name_en: "Flour", group: "topic" },
      { id: "espresso", slug: "espresso", name_fa: "اسپرسو", name_en: "Espresso", group: "topic" },
    ];
    const prod = {
      slug: "flour-bag",
      tags: ["bread", "flour"],
      published: true,
    } as unknown as Product;

    const related = suggestRelatedTags({
      slug: "bread",
      recipes: [bakeryRecipe, unrelatedRecipe],
      articles,
      products: [prod],
      allTags,
      max: 5,
    });
    expect(related.map((t) => t.slug)).toEqual(["fermentation", "flour"]);
  });
});
