import type { ContentPlaylist } from "@/data/types";
import { CALCULATORS, type CalculatorDefinition } from "@/lib/tools/calculator-registry";
import type { Article, RecipeFamily, Variation } from "@/data/types";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";

const VERTICAL_TOOL_FALLBACKS: Record<string, string[]> = {
  bakery: ["bread-scaler", "pizza-dough", "hydration-adjuster"],
  coffee: ["coffee-ratio", "coffee-brew-timer", "coffee-extraction"],
  drinks: ["syrup-dilution", "beverage-batch", "ingredient-unit-converter"],
  pastry: ["pan-size", "oven-temperature", "ingredients-per-serving"],
  cooking: ["ingredients-per-serving", "brine-percent", "recipe-schedule"],
  health: ["nutrition-from-ingredients", "nutrition-per-serving", "ingredients-per-serving"],
};

function liveToolBySlug(slug: string): CalculatorDefinition | undefined {
  return CALCULATORS.find((tool) => tool.slug === slug && tool.status === "live");
}

function scoreTagAndVerticalOverlap(
  targetTags: readonly string[],
  targetVertical: string,
  candidateTags: readonly string[],
  candidateVertical: string,
): number {
  const tagSet = new Set(targetTags);
  let score = 0;
  for (const tag of candidateTags) {
    if (tagSet.has(tag)) score += 3;
  }
  if (candidateVertical === targetVertical) score += 2;
  return score;
}

/**
 * Returns live BYTE tools ordered with explicit editorial/variation picks first,
 * followed by vertical-matched defaults up to `max`.
 */
export function suggestToolsForContext({
  explicitToolSlugs = [],
  fallbackToolSlugs = [],
  vertical,
  max = 3,
}: {
  explicitToolSlugs?: readonly string[];
  fallbackToolSlugs?: readonly string[];
  vertical?: string;
  max?: number;
}): CalculatorDefinition[] {
  const ordered = [
    ...explicitToolSlugs,
    ...fallbackToolSlugs,
    ...(vertical ? VERTICAL_TOOL_FALLBACKS[vertical] ?? [] : []),
  ];
  const seen = new Set<string>();
  const result: CalculatorDefinition[] = [];
  for (const raw of ordered) {
    const slug = raw.trim();
    if (!slug || seen.has(slug)) continue;
    const def = liveToolBySlug(slug);
    if (!def) continue;
    seen.add(slug);
    result.push(def);
    if (result.length >= max) break;
  }
  return result;
}

export function suggestArticlesForRecipe({
  recipe,
  variation,
  allArticles,
  max = 3,
}: {
  recipe: RecipeFamily;
  variation?: Variation;
  allArticles: readonly Article[];
  max?: number;
}): Article[] {
  const seen = new Set<string>();
  const result: Article[] = [];
  const bySlug = new Map(allArticles.map((a) => [a.slug, a]));

  for (const slug of [
    ...(variation?.related_article_ids ?? []),
    ...(recipe.related_article_ids ?? []),
  ]) {
    const found = bySlug.get(slug);
    if (found && !seen.has(found.slug)) {
      seen.add(found.slug);
      result.push(found);
      if (result.length >= max) return result;
    }
  }

  const scored = allArticles
    .filter((a) => !seen.has(a.slug))
    .map((article) => ({
      article,
      score: scoreTagAndVerticalOverlap(
        recipe.tags,
        recipe.vertical,
        article.tags,
        article.vertical,
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || b.article.publish_date.localeCompare(a.article.publish_date),
    );

  for (const entry of scored) {
    result.push(entry.article);
    if (result.length >= max) break;
  }
  return result;
}

export function suggestRecipesForArticle({
  article,
  allRecipes,
  max = 3,
}: {
  article: Article;
  allRecipes: readonly RecipeFamily[];
  max?: number;
}): RecipeFamily[] {
  const seen = new Set<string>();
  const result: RecipeFamily[] = [];
  const bySlug = new Map(allRecipes.map((r) => [r.slug, r]));

  for (const slug of article.related_recipe_ids ?? []) {
    const found = bySlug.get(slug);
    if (found && !seen.has(found.slug)) {
      seen.add(found.slug);
      result.push(found);
      if (result.length >= max) return result;
    }
  }

  const scored = allRecipes
    .filter((r) => !seen.has(r.slug))
    .map((recipe) => ({
      recipe,
      score: scoreTagAndVerticalOverlap(
        article.tags,
        article.vertical,
        recipe.tags,
        recipe.vertical,
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.recipe.featured) - Number(a.recipe.featured));

  for (const entry of scored) {
    result.push(entry.recipe);
    if (result.length >= max) break;
  }
  return result;
}

export function suggestContentForTool<P extends PublicPlaylistSummary | ContentPlaylist>({
  toolSlug,
  toolVertical,
  allRecipes,
  allArticles,
  allPlaylists,
  max = 3,
}: {
  toolSlug: string;
  toolVertical: string;
  allRecipes: readonly RecipeFamily[];
  allArticles: readonly Article[];
  allPlaylists: readonly P[];
  max?: number;
}): {
  recipes: RecipeFamily[];
  articles: Article[];
  playlists: P[];
} {
  const explicitRecipes = allRecipes.filter(
    (r) =>
      r.related_tool_ids?.includes(toolSlug) ||
      r.variations.some((v) => v.related_tool_ids?.includes(toolSlug)),
  );
  const verticalRecipes = allRecipes.filter(
    (r) =>
      !explicitRecipes.includes(r) &&
      (r.vertical === toolVertical || r.secondary_verticals?.includes(toolVertical)),
  );
  const recipes = [...explicitRecipes, ...verticalRecipes].slice(0, max);

  const explicitArticles = allArticles.filter((a) => a.related_tool_ids?.includes(toolSlug));
  const verticalArticles = allArticles.filter(
    (a) => !explicitArticles.includes(a) && a.vertical === toolVertical,
  );
  const articles = [...explicitArticles, ...verticalArticles].slice(0, max);

  const matchedRecipeSlugs = new Set(recipes.map((r) => r.slug));
  const matchedArticleSlugs = new Set(articles.map((a) => a.slug));

  const explicitPlaylists = allPlaylists.filter(
    (pl) => "relatedToolIds" in pl && Array.isArray(pl.relatedToolIds) && pl.relatedToolIds.includes(toolSlug),
  );
  const itemMatchedPlaylists = allPlaylists.filter((pl) => {
    if (explicitPlaylists.includes(pl)) return false;
    if (!("items" in pl) || !Array.isArray(pl.items)) return false;
    return pl.items.some(
      (item) =>
        (item.kind === "recipe" && matchedRecipeSlugs.has(item.slug)) ||
        (item.kind === "article" && matchedArticleSlugs.has(item.slug)),
    );
  });
  const playlists = [...explicitPlaylists, ...itemMatchedPlaylists].slice(0, max);

  return { recipes, articles, playlists };
}
