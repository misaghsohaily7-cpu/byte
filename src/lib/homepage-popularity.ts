import { cache } from "react";
import type { Article, RecipeFamily } from "@/data/types";
import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";
import { buildHeroMosaicItems, toArticlePortalItem, toRecipePortalItem, type HomePortalItem } from "@/lib/homepage-portal";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import type { SiteConfig } from "@/lib/site-config";

export interface HomepagePopularityMaps {
  recipeViewsBySlug: Record<string, number>;
  articleViewsBySlug: Record<string, number>;
  favoritesBySlug: Record<string, number>;
  commentsByRecipeId: Record<string, number>;
}

const EMPTY_POPULARITY_MAPS: HomepagePopularityMaps = {
  recipeViewsBySlug: {},
  articleViewsBySlug: {},
  favoritesBySlug: {},
  commentsByRecipeId: {},
};

/**
 * Loads aggregated 30-day page views, favorites, and approved comments for recipes and articles.
 * Never fails public SSR if analytics tables are empty or unavailable.
 */
export const getHomepagePopularityMaps = cache(async (): Promise<HomepagePopularityMaps> => {
  return withMemoryCache("homepage:popularity:v1", 60_000, async () => {
    try {
      const now = new Date();
      const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const thirtyDaysAgo = new Date(todayStart.getTime() - 29 * 86_400_000);

      const [
        recipesMeta,
        articlesMeta,
        dailyViews,
        todayRawViews,
        favoriteGroups,
        commentGroups,
      ] = await Promise.all([
        db.recipe.findMany({ where: { published: true }, select: { id: true, slug: true } }),
        db.article.findMany({ where: { published: true }, select: { id: true, slug: true } }),
        db.pageViewDaily.groupBy({
          by: ["entityType", "entityId"],
          where: {
            date: { gte: thirtyDaysAgo },
            entityType: { in: ["recipe", "article"] },
          },
          _sum: { views: true },
        }),
        db.pageView.groupBy({
          by: ["entityType", "entityId"],
          where: {
            date: { gte: todayStart },
            entityType: { in: ["recipe", "article"] },
          },
          _count: { _all: true },
        }),
        db.favorite.groupBy({
          by: ["contentId"],
          where: { contentType: "recipe" },
          _count: { _all: true },
        }),
        db.comment.groupBy({
          by: ["contentId"],
          where: { status: "published" },
          _count: { _all: true },
        }),
      ]);

      const recipeSlugById = new Map(recipesMeta.map((r) => [r.id, r.slug]));
      const articleSlugById = new Map(articlesMeta.map((a) => [a.id, a.slug]));

      const recipeViewsBySlug: Record<string, number> = {};
      const articleViewsBySlug: Record<string, number> = {};

      const addView = (entityType: string, entityId: string, count: number) => {
        if (count <= 0) return;
        if (entityType === "recipe") {
          const slug = recipeSlugById.get(entityId) ?? entityId;
          recipeViewsBySlug[slug] = (recipeViewsBySlug[slug] ?? 0) + count;
        } else if (entityType === "article") {
          const slug = articleSlugById.get(entityId) ?? entityId;
          articleViewsBySlug[slug] = (articleViewsBySlug[slug] ?? 0) + count;
        }
      };

      for (const row of dailyViews) {
        addView(row.entityType, row.entityId, row._sum.views ?? 0);
      }
      for (const row of todayRawViews) {
        addView(row.entityType, row.entityId, row._count._all);
      }

      const favoritesBySlug: Record<string, number> = {};
      for (const row of favoriteGroups) {
        const slug = recipeSlugById.get(row.contentId) ?? row.contentId;
        favoritesBySlug[slug] = (favoritesBySlug[slug] ?? 0) + row._count._all;
      }

      const commentsByRecipeId: Record<string, number> = {};
      for (const row of commentGroups) {
        commentsByRecipeId[row.contentId] = row._count._all;
      }

      return { recipeViewsBySlug, articleViewsBySlug, favoritesBySlug, commentsByRecipeId };
    } catch {
      return EMPTY_POPULARITY_MAPS;
    }
  });
});

export function scoreRecipePopularity(recipe: RecipeFamily, maps: HomepagePopularityMaps): number {
  const views = maps.recipeViewsBySlug[recipe.slug] ?? 0;
  const favorites = maps.favoritesBySlug[recipe.slug] ?? 0;
  const comments = recipe.id ? (maps.commentsByRecipeId[recipe.id] ?? 0) : 0;
  const hasRealImage = recipe.image && !isPlaceholderImage(recipe.image) ? 10 : 0;
  const featuredBoost = recipe.featured ? 15 : 0;
  const multiVariationBoost = (recipe.variations?.length ?? 0) > 1 ? 4 : 0;
  return views * 4 + favorites * 6 + comments * 5 + featuredBoost + hasRealImage + multiVariationBoost;
}

export function scoreArticlePopularity(article: Article, maps: HomepagePopularityMaps): number {
  const views = maps.articleViewsBySlug[article.slug] ?? 0;
  const hasRealCover = article.cover && !isPlaceholderImage(article.cover) ? 8 : 0;
  return views * 4 + hasRealCover;
}

export function rankRecipesByPopularity(
  recipes: RecipeFamily[],
  maps: HomepagePopularityMaps,
): RecipeFamily[] {
  return [...recipes].sort((a, b) => {
    const scoreDiff = scoreRecipePopularity(b, maps) - scoreRecipePopularity(a, maps);
    if (scoreDiff !== 0) return scoreDiff;
    const bUpdated = b.updated_at ? Date.parse(b.updated_at) : 0;
    const aUpdated = a.updated_at ? Date.parse(a.updated_at) : 0;
    if (bUpdated !== aUpdated) return bUpdated - aUpdated;
    return a.slug.localeCompare(b.slug);
  });
}

export function rankArticlesByPopularity(
  articles: Article[],
  maps: HomepagePopularityMaps,
): Article[] {
  return [...articles].sort((a, b) => {
    const scoreDiff = scoreArticlePopularity(b, maps) - scoreArticlePopularity(a, maps);
    if (scoreDiff !== 0) return scoreDiff;
    const bUpdated = b.updated_at ? Date.parse(b.updated_at) : 0;
    const aUpdated = a.updated_at ? Date.parse(a.updated_at) : 0;
    if (bUpdated !== aUpdated) return bUpdated - aUpdated;
    return a.slug.localeCompare(b.slug);
  });
}

/**
 * Resolves the primary homepage spotlight and up to 4 bento mosaic tiles.
 * - `mode === "manual"` honors admin-selected slugs first, then fills empty slots automatically.
 * - `mode === "popular"` ranks all published content by real views, favorites, comments & quality signals.
 */
export function resolveHomepageHero({
  recipes,
  articles,
  siteConfig,
  maps,
}: {
  recipes: RecipeFamily[];
  articles: Article[];
  siteConfig: SiteConfig;
  maps: HomepagePopularityMaps;
}): {
  featuredRecipe: RecipeFamily | undefined;
  heroMosaicItems: HomePortalItem[];
  rankedRecipes: RecipeFamily[];
  rankedArticles: Article[];
} {
  const rankedRecipes = rankRecipesByPopularity(recipes, maps);
  const rankedArticles = rankArticlesByPopularity(articles, maps);
  const recipeBySlug = new Map(recipes.map((r) => [r.slug, r]));
  const articleBySlug = new Map(articles.map((a) => [a.slug, a]));

  const isManual = siteConfig.hero.mode === "manual";
  const manualSpotlight = isManual && siteConfig.hero.featuredRecipeSlug
    ? recipeBySlug.get(siteConfig.hero.featuredRecipeSlug)
    : undefined;
  const featuredRecipe = manualSpotlight ?? rankedRecipes[0];

  const chosenMosaic: HomePortalItem[] = [];
  const seen = new Set<string>();
  const pushMosaic = (item: HomePortalItem) => {
    const key = `${item.kind}:${item.slug}`;
    if (item.kind === "recipe" && item.slug === featuredRecipe?.slug) return;
    if (seen.has(key) || chosenMosaic.length >= 4) return;
    seen.add(key);
    chosenMosaic.push(item);
  };

  if (isManual) {
    for (const ref of siteConfig.hero.mosaicItems) {
      if (ref.startsWith("recipe:")) {
        const found = recipeBySlug.get(ref.slice("recipe:".length));
        if (found) pushMosaic(toRecipePortalItem(found));
      } else if (ref.startsWith("article:")) {
        const found = articleBySlug.get(ref.slice("article:".length));
        if (found) pushMosaic(toArticlePortalItem(found));
      }
    }
  }

  if (chosenMosaic.length < 4) {
    const autoFill = buildHeroMosaicItems({
      recipes: rankedRecipes,
      articles: rankedArticles,
      excludeRecipeSlug: featuredRecipe?.slug,
    });
    for (const item of autoFill) {
      pushMosaic(item);
    }
  }

  return {
    featuredRecipe,
    heroMosaicItems: chosenMosaic,
    rankedRecipes,
    rankedArticles,
  };
}
