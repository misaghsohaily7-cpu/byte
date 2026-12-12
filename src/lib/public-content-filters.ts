import { normalizeFa } from "@/data/shared";
import { recipeMatchesVertical } from "@/lib/recipe-portions";
import type { Article, Ingredient, RecipeFamily, Tag } from "@/data/types";

export type RecipeFilterCriteria = {
  query?: string;
  ingredientIds?: readonly string[];
  tagSlugs?: readonly string[];
  vertical?: string;
  category?: string;
  difficulty?: string;
  minActiveMinutes?: number;
  maxActiveMinutes?: number;
  minTotalMinutes?: number;
  maxTotalMinutes?: number;
};

export type ArticleFilterCriteria = {
  query?: string;
  tagSlugs?: readonly string[];
  articleType?: string;
  vertical?: string;
  authorSlug?: string;
  minReadingMinutes?: number;
  maxReadingMinutes?: number;
};

function normalizedTerms(query: string): string[] {
  return normalizeFa(query)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ـ/g, "")
    .split(/\s+/)
    .filter(Boolean);
}

function containsEveryTerm(haystack: string, query: string): boolean {
  const terms = normalizedTerms(query);
  if (terms.length === 0) return true;
  const normalizedHaystack = normalizeFa(haystack).normalize("NFKD").replace(/\p{M}/gu, "").replace(/ـ/g, "");
  return terms.every((term) => normalizedHaystack.includes(term));
}

export function matchesSearchTerms(haystack: string, query: string): boolean {
  return containsEveryTerm(haystack, query);
}

export function recipeIngredientIds(recipe: Pick<RecipeFamily, "variations">): string[] {
  return [...new Set(recipe.variations.flatMap((variation) => variation.formula.items.map((item) => item.ingredient)))];
}

export function recipeSearchText(
  recipe: RecipeFamily,
  ingredientsById: ReadonlyMap<string, Ingredient>,
  tagsBySlug: ReadonlyMap<string, Tag>,
): string {
  const ingredientText = recipeIngredientIds(recipe).flatMap((id) => {
    const ingredient = ingredientsById.get(id);
    return ingredient ? [id, ingredient.name_fa, ingredient.name_en] : [id];
  });
  const tagText = recipe.tags.flatMap((slug) => {
    const tag = tagsBySlug.get(slug);
    return tag ? [slug, tag.name_fa, tag.name_en] : [slug];
  });
  const authorText = recipe.variations.flatMap((variation) =>
    variation.author ? [variation.author.name, variation.author.title ?? "", variation.author.slug ?? ""] : [],
  );
  const careText = recipe.care ? Object.values(recipe.care).filter((value): value is string => Boolean(value)) : [];
  return [
    recipe.slug,
    recipe.title_fa,
    recipe.title_en,
    recipe.description_fa,
    recipe.description_en,
    ...recipe.story_fa,
    ...recipe.story_en,
    ...authorText,
    recipe.category,
    recipe.vertical,
    ...(recipe.secondary_verticals ?? []),
    String(recipe.servings ?? ""),
    recipe.why_works_fa ?? "",
    recipe.why_works_en ?? "",
    recipe.safety_fa ?? "",
    recipe.safety_en ?? "",
    ...careText,
    ...(recipe.faq ?? []).flatMap((row) => [row.q_fa, row.q_en, row.a_fa, row.a_en]),
    ...(recipe.schedule ?? []).flatMap((row) => [row.title_fa, row.title_en, row.desc_fa ?? "", row.desc_en ?? ""]),
    ...(recipe.troubleshooting ?? []).flatMap((row) => [row.problem_fa, row.problem_en, row.cause_fa, row.cause_en, row.fix_fa, row.fix_en]),
    ...(recipe.temp_guide ?? []).flatMap((row) => [row.stage_fa, row.stage_en, row.temp, row.note_fa ?? "", row.note_en ?? ""]),
    ...(recipe.substitutions ?? []).flatMap((row) => [row.ingredient_fa, row.ingredient_en, row.substitute_fa, row.substitute_en, row.ratio_fa ?? "", row.ratio_en ?? "", row.note_fa ?? "", row.note_en ?? ""]),
    ...(recipe.tips ?? []).filter((row) => !row.is_pro_tip).flatMap((row) => [row.text_fa, row.text_en]),
    ...(recipe.nutrition ?? []).flatMap((row) => [row.label, row.amount, row.unit, row.daily_value ?? ""]),
    ...(recipe.equipment ?? []).map((row) => row.name),
    recipe.brew_params?.ratio_label ?? "",
    recipe.brew_params?.grind_fa ?? "",
    recipe.brew_params?.grind_en ?? "",
    recipe.serve_params?.glass_fa ?? "",
    recipe.serve_params?.glass_en ?? "",
    recipe.serve_params?.note_fa ?? "",
    recipe.serve_params?.note_en ?? "",
    ...(recipe.related_recipe_ids ?? []),
    ...(recipe.related_article_ids ?? []),
    ...(recipe.related_product_ids ?? []),
    ...recipe.variations.flatMap((variation) => [variation.slug, variation.name_fa, variation.name_en, variation.source]),
    ...ingredientText,
    ...tagText,
  ].join(" ");
}

export function matchesRecipeFilters(
  recipe: RecipeFamily,
  criteria: RecipeFilterCriteria,
  ingredientsById: ReadonlyMap<string, Ingredient>,
  tagsBySlug: ReadonlyMap<string, Tag>,
): boolean {
  if (criteria.vertical && !recipeMatchesVertical(recipe, criteria.vertical)) return false;
  if (criteria.category && recipe.category !== criteria.category) return false;
  if (criteria.difficulty && recipe.difficulty !== criteria.difficulty) return false;

  const ingredientIds = new Set(recipeIngredientIds(recipe));
  if ((criteria.ingredientIds ?? []).some((id) => !ingredientIds.has(id))) return false;
  if ((criteria.tagSlugs ?? []).some((slug) => !recipe.tags.includes(slug))) return false;

  const activeMinutes = recipe.prep_min + recipe.cook_min;
  const totalMinutes = activeMinutes + (recipe.rest_min ?? 0);
  if (typeof criteria.maxActiveMinutes === "number" && activeMinutes > criteria.maxActiveMinutes) return false;
  if (typeof criteria.minActiveMinutes === "number" && activeMinutes < criteria.minActiveMinutes) return false;
  if (typeof criteria.maxTotalMinutes === "number" && totalMinutes > criteria.maxTotalMinutes) return false;
  if (typeof criteria.minTotalMinutes === "number" && totalMinutes < criteria.minTotalMinutes) return false;

  return matchesSearchTerms(recipeSearchText(recipe, ingredientsById, tagsBySlug), criteria.query ?? "");
}

/** Article block content, without accidentally searching stringified objects. */
export function articleBodyText(article: Pick<Article, "body_fa" | "body_en">): string[] {
  return [...article.body_fa, ...article.body_en].flatMap((block) => {
    if (block.type === "paragraph") return [block.text];
    if (block.type === "video") return [block.caption_fa ?? "", block.caption_en ?? ""];
    return [block.alt_fa ?? "", block.alt_en ?? ""];
  }).filter(Boolean);
}

export function articleSearchText(article: Article, tagsBySlug: ReadonlyMap<string, Tag>): string {
  const tagText = article.tags.flatMap((slug) => {
    const tag = tagsBySlug.get(slug);
    return tag ? [slug, tag.name_fa, tag.name_en] : [slug];
  });
  return [
    article.slug,
    article.title_fa,
    article.title_en,
    article.excerpt_fa,
    article.excerpt_en,
    ...articleBodyText(article),
    ...(article.takeaways ?? []).flatMap((takeaway) => [takeaway.text_fa, takeaway.text_en]),
    ...tagText,
    article.author?.name ?? "",
    article.author?.title ?? "",
    article.author?.slug ?? "",
    article.vertical,
    article.series_name ?? "",
    article.series_position?.toString() ?? "",
    article.publish_date,
    ...(article.related_recipe_ids ?? []),
    ...(article.related_article_ids ?? []),
    ...(article.related_product_ids ?? []),
  ].join(" ");
}

export function matchesArticleFilters(
  article: Article,
  criteria: ArticleFilterCriteria,
  tagsBySlug: ReadonlyMap<string, Tag>,
  readingMinutes: number,
): boolean {
  if (criteria.vertical && article.vertical !== criteria.vertical) return false;
  if (criteria.articleType && !article.tags.includes(criteria.articleType)) return false;
  if (criteria.authorSlug && article.author?.slug !== criteria.authorSlug) return false;
  if ((criteria.tagSlugs ?? []).some((slug) => !article.tags.includes(slug))) return false;
  if (typeof criteria.minReadingMinutes === "number" && readingMinutes < criteria.minReadingMinutes) return false;
  if (typeof criteria.maxReadingMinutes === "number" && readingMinutes > criteria.maxReadingMinutes) return false;
  return matchesSearchTerms(articleSearchText(article, tagsBySlug), criteria.query ?? "");
}
