import { describe, expect, it } from "vitest";
import type { Article, Ingredient, RecipeFamily, Tag } from "@/data/types";
import { getReadingMinutes } from "@/data/shared";
import {
  articleBodyText,
  matchesArticleFilters,
  matchesRecipeFilters,
  recipeIngredientIds,
} from "@/lib/public-content-filters";

const chicken: Ingredient = { id: "chicken-breast", name_fa: "سینه مرغ", name_en: "Chicken breast", type: "additive" };
const rice: Ingredient = { id: "rice", name_fa: "برنج", name_en: "Rice", type: "additive" };
const tag: Tag = { id: "dinner", slug: "dinner", name_fa: "شام", name_en: "Dinner" };

const recipe = {
  slug: "chicken-rice",
  title_fa: "غذای ساده",
  title_en: "Simple meal",
  vertical: "cooking",
  category: "rice",
  difficulty: "easy",
  prep_min: 15,
  cook_min: 25,
  rest_min: 0,
  description_fa: "یک غذای خانگی",
  description_en: "A home-cooked meal",
  story_fa: [],
  story_en: [],
  tags: ["dinner"],
  variations: [{
    formula: { items: [{ ingredient: chicken.id }, { ingredient: rice.id }] },
    name_fa: "نسخهٔ اصلی",
    name_en: "Original",
    source: "",
  }],
} as unknown as RecipeFamily;

const article = {
  id: "article-1",
  slug: "home-cooking",
  title_fa: "آشپزی خانگی",
  title_en: "Home cooking",
  excerpt_fa: "راهنمای شام",
  excerpt_en: "Dinner guide",
  body_fa: [{ type: "paragraph", text: "چطور برنج را بپزیم" }],
  body_en: [{ type: "paragraph", text: "How to cook rice" }],
  cover: "",
  vertical: "cooking",
  tags: ["dinner"],
  related_recipe_ids: [],
  related_article_ids: [],
  related_product_ids: [],
  publish_date: "2026-01-01",
} as Article;

describe("public content filters", () => {
  const ingredients = new Map([[chicken.id, chicken], [rice.id, rice]]);
  const tags = new Map([[tag.slug, tag]]);

  it("searches a recipe by localized ingredient names, across every variation", () => {
    expect(recipeIngredientIds(recipe)).toEqual([chicken.id, rice.id]);
    expect(matchesRecipeFilters(recipe, { query: "مرغ" }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(recipe, { query: "chicken" }, ingredients, tags)).toBe(true);
  });

  it("searches public recipe guidance and equipment fields", () => {
    const richRecipe = {
      ...recipe,
      why_works_fa: "برای برشته‌شدن بهتر، دما را بالا ببرید",
      equipment: [{ name: "cast iron pan" }],
      tips: [{ text_fa: "مرغ را خشک کنید", text_en: "Pat the chicken dry" }],
    } as RecipeFamily;
    expect(matchesRecipeFilters(richRecipe, { query: "cast iron" }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(richRecipe, { query: "برشته‌شدن" }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(richRecipe, { query: "chicken dry" }, ingredients, tags)).toBe(true);
  });

  it("requires every explicitly selected ingredient and topic", () => {
    expect(matchesRecipeFilters(recipe, { ingredientIds: [chicken.id, rice.id], tagSlugs: ["dinner"] }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(recipe, { ingredientIds: [chicken.id, "onion"] }, ingredients, tags)).toBe(false);
  });
  it("discovers a recipe in its primary and related verticals without bypassing other facets", () => {
    const multi = { ...recipe, secondary_verticals: ["bakery"] };
    expect(matchesRecipeFilters(multi, { vertical: "cooking" }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(multi, { vertical: "bakery" }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(multi, { vertical: "coffee" }, ingredients, tags)).toBe(false);
    expect(matchesRecipeFilters(multi, { vertical: "bakery", ingredientIds: ["onion"] }, ingredients, tags)).toBe(false);
  });

  it("keeps active cooking time distinct from total time with resting", () => {
    const restedRecipe = { ...recipe, rest_min: 120 } as RecipeFamily;
    expect(matchesRecipeFilters(restedRecipe, { maxActiveMinutes: 60 }, ingredients, tags)).toBe(true);
    expect(matchesRecipeFilters(restedRecipe, { maxTotalMinutes: 60 }, ingredients, tags)).toBe(false);
    expect(matchesRecipeFilters(restedRecipe, { minTotalMinutes: 61 }, ingredients, tags)).toBe(true);
  });

  it("searches article paragraphs and metadata without stringifying block objects", () => {
    expect(articleBodyText(article)).toContain("چطور برنج را بپزیم");
    expect(matchesArticleFilters(article, { query: "برنج شام" }, tags, 4)).toBe(true);
    expect(matchesArticleFilters(article, { minReadingMinutes: 5 }, tags, 4)).toBe(false);
  });

  it("filters articles by a type tag without changing ordinary topic matching", () => {
    const guide = { ...article, tags: ["dinner", "guide"] } as Article;
    expect(matchesArticleFilters(guide, { articleType: "guide" }, tags, 4)).toBe(true);
    expect(matchesArticleFilters(guide, { articleType: "review" }, tags, 4)).toBe(false);
    expect(matchesArticleFilters(guide, { articleType: "guide", tagSlugs: ["dinner"] }, tags, 4)).toBe(true);
  });

  it("finds article authors and series metadata", () => {
    const seriesArticle = {
      ...article,
      author: { name: "Ali", title: null, avatar: null, slug: "ali-cooks" },
      series_name: "نان خانگی",
      series_position: 2,
    } as Article;
    expect(matchesArticleFilters(seriesArticle, { query: "ali-cooks" }, tags, 1)).toBe(true);
    expect(matchesArticleFilters(seriesArticle, { query: "نان خانگی" }, tags, 1)).toBe(true);
  });

  it("calculates reading time from article text blocks", () => {
    const longArticle = {
      ...article,
      body_en: [{ type: "paragraph", text: Array(201).fill("word").join(" ") }],
    } as Article;
    expect(getReadingMinutes(longArticle, "en")).toBe(2);
  });
});
