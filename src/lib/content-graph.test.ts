import { describe, expect, it } from "vitest";
import type { Article, RecipeFamily } from "@/data/types";
import {
  suggestArticlesForRecipe,
  suggestContentForTool,
  suggestRecipesForArticle,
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
});
