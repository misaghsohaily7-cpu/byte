import type { Article, RecipeFamily } from "@/data/types";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { toPersianDigits } from "@/lib/design/numbers";

export type HomePortalItem = {
  kind: "recipe" | "article";
  slug: string;
  href: string;
  titleFa: string;
  titleEn: string;
  image: string;
  verticalId: string;
  metaFa: string;
  metaEn: string;
};

function recipeMosaicImage(recipe: Pick<RecipeFamily, "slug" | "image">): string {
  if (
    recipe.slug === "mexican-chicken-fajitas-mexican-chicken-fajitas" &&
    isPlaceholderImage(recipe.image)
  ) {
    return "/img/mexican-chicken-fajitas-spotlight.webp";
  }
  return recipe.image;
}

export function toRecipePortalItem(recipe: RecipeFamily): HomePortalItem {
  const mins = recipe.prep_min + recipe.cook_min;
  return {
    kind: "recipe",
    slug: recipe.slug,
    href: `/recipes/${recipe.slug}`,
    titleFa: recipe.title_fa,
    titleEn: recipe.title_en,
    image: recipeMosaicImage(recipe),
    verticalId: recipe.vertical,
    metaFa: mins > 0 ? formatRecipeDuration(mins, true) : "دستور پخت",
    metaEn: mins > 0 ? formatRecipeDuration(mins, false) : "Recipe",
  };
}

export function toArticlePortalItem(article: Article): HomePortalItem {
  const minFa = article.reading_minutes_fa ?? 4;
  const minEn = article.reading_minutes_en ?? 4;
  return {
    kind: "article",
    slug: article.slug,
    href: `/log/${article.slug}`,
    titleFa: article.title_fa,
    titleEn: article.title_en,
    image: article.cover,
    verticalId: article.vertical,
    metaFa: `${toPersianDigits(minFa)} دقیقه مطالعه`,
    metaEn: `${minEn} min read`,
  };
}

/**
 * Selects up to 4 visual tiles for the Zoomg-style Bento mosaic (2 recipes + 2 articles
 * balanced when available, falling back to remaining items), skipping the main spotlight.
 */
export function buildHeroMosaicItems({
  recipes,
  articles,
  excludeRecipeSlug,
}: {
  recipes: RecipeFamily[];
  articles: Article[];
  excludeRecipeSlug?: string;
}): HomePortalItem[] {
  const picked: HomePortalItem[] = [];
  const seen = new Set<string>();
  const recipePool = recipes.filter((r) => r.slug !== excludeRecipeSlug);

  const pushUnique = (item: HomePortalItem) => {
    const key = `${item.kind}:${item.slug}`;
    if (seen.has(key) || picked.length >= 4) return;
    seen.add(key);
    picked.push(item);
  };

  for (const r of recipePool.slice(0, 2)) pushUnique(toRecipePortalItem(r));
  for (const a of articles.slice(0, 2)) pushUnique(toArticlePortalItem(a));
  for (const r of recipePool.slice(2)) pushUnique(toRecipePortalItem(r));
  for (const a of articles.slice(2)) pushUnique(toArticlePortalItem(a));

  return picked;
}

/**
 * Selects up to 5 concise curated items for the homepage sidebar "Editor's Picks" box.
 */
export function buildEditorPicks({
  featuredRecipes,
  articles,
  excludeRecipeSlug,
}: {
  featuredRecipes: RecipeFamily[];
  articles: Article[];
  excludeRecipeSlug?: string;
}): HomePortalItem[] {
  const picked: HomePortalItem[] = [];
  const seen = new Set<string>();
  const poolRecipes = featuredRecipes.filter((r) => r.slug !== excludeRecipeSlug);
  const max = Math.max(poolRecipes.length, articles.length);

  for (let i = 0; i < max && picked.length < 5; i += 1) {
    const r = poolRecipes[i];
    if (r && !seen.has(`recipe:${r.slug}`)) {
      seen.add(`recipe:${r.slug}`);
      picked.push(toRecipePortalItem(r));
    }
    if (picked.length >= 5) break;
    const a = articles[i];
    if (a && !seen.has(`article:${a.slug}`)) {
      seen.add(`article:${a.slug}`);
      picked.push(toArticlePortalItem(a));
    }
  }
  return picked;
}
