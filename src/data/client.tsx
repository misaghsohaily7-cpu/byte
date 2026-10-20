"use client";

import type { ReactNode } from "react";
import {
  Article,
  ContentPlaylist,
  Formula,
  Ingredient,
  Product,
  RecipeFamily,
  Tag,
  Variation,
  Vertical,
} from "./types";
import { normalizeFa, resolveVerticalName, type SearchHit } from "./shared";
import {
  articleSearchText,
  matchesSearchTerms,
  recipeSearchText,
} from "@/lib/public-content-filters";

/**
 * BYTE data layer - CLIENT half (R3-M Step 3, repository switch).
 *
 * The browser can never touch Prisma/Postgres directly, so the root layout
 * (server) fetches the FULL content snapshot from PostgreSQL once per render
 * and hands it to <ContentProvider>. Every sync getter below has the SAME
 * name/contract as the pre-switch JSON getters - client call sites only
 * changed their import path ("@/data" -> "@/data/client"), never their code.
 *
 * Snapshot invariant: exactly ONE layout-level provider exists, so the whole
 * app always renders (and acts) against one identical snapshot. The provider
 * stores it during its render body - children (SSR, hydration and event
 * handlers alike) read the module store, mirroring how the old bundled JSON
 * consts worked. Replaces the old static RECIPES/ARTICLES/... consts.
 */

export * from "./shared";

export type Bilingual = Record<string, unknown>;
export type Lang = "fa" | "en";

type ContentSnapshot = {
  verticals: Vertical[];
  ingredients: Ingredient[];
  tags: Tag[];
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
  playlists?: ContentPlaylist[];
};
export type { ContentSnapshot };

let SNAPSHOT: ContentSnapshot | null = null;

function snap(): ContentSnapshot {
  if (!SNAPSHOT) {
    throw new Error(
      "BYTE content snapshot not ready - ContentProvider must mount before any data read",
    );
  }
  return SNAPSHOT;
}

export function ContentProvider({
  content,
  children,
}: {
  content: ContentSnapshot;
  children: ReactNode;
}) {
  // Deliberate render-body store sync (react-hooks/globals suppressed):
  // SSR renders children synchronously BEFORE any effect can run, so the
  // store must be ready during the first render pass. SAFE by invariant:
  // exactly ONE layout-level provider exists and every render assigns the
  // SAME immutable snapshot - idempotent, no cross-render divergence.
  // eslint-disable-next-line react-hooks/globals
  SNAPSHOT = content;
  return <>{children}</>;
}

/* ------------------------------------------------------------------ */
/* Query helpers (pure, synchronous, read-only) - same contracts       */
/* ------------------------------------------------------------------ */

export function getVerticals(): Vertical[] {
  return snap().verticals;
}

export function getVertical(id: string): Vertical | undefined {
  return snap().verticals.find((v) => v.id === id);
}

/**
 * Rail F5 — bilingual vertical name fallback pipeline. Fallback order:
 * registry name (per language) → the registry name in the OTHER locale →
 * the raw id. Callers pass the user's lang so /log never shows a raw slug
 * when the snapshot has the vertical.
 */
export function getVerticalDisplayName(
  id: string,
  lang: "fa" | "en",
): string {
  const v = getVertical(id);
  return resolveVerticalName(id, v?.name_fa, v?.name_en, lang);
}

export function getRecipes(vertical?: string): RecipeFamily[] {
  const recipes = snap().recipes;
  return vertical ? recipes.filter((r) => r.vertical === vertical) : [...recipes];
}

export function getRecipeBySlug(slug: string): RecipeFamily | undefined {
  return snap().recipes.find((r) => r.slug === slug);
}

export function getVariation(
  recipeSlug: string,
  variationSlug: string,
): { recipe: RecipeFamily; variation: Variation } | undefined {
  const recipe = getRecipeBySlug(recipeSlug);
  const variation = recipe?.variations.find((v) => v.slug === variationSlug);
  return recipe && variation ? { recipe, variation } : undefined;
}

/**
 * Featured pick for the home card. Fallback: the first snapshot recipe when
 * nothing is marked featured. Undefined ONLY when the snapshot has zero
 * recipes (fresh/empty database) — callers render the section's empty
 * state, never crash on `.image`.
 */
export function getFeaturedRecipe(): RecipeFamily | undefined {
  const recipes = snap().recipes;
  return recipes.find((r) => r.featured) ?? recipes[0];
}

export function getArticles(vertical?: string): Article[] {
  const articles = snap().articles;
  const list = vertical ? articles.filter((a) => a.vertical === vertical) : [...articles];
  return list.sort((a, b) => b.publish_date.localeCompare(a.publish_date));
}

export function getArticleBySlug(slug: string): Article | undefined {
  return snap().articles.find((a) => a.slug === slug);
}

export function getLatestArticles(count: number): Article[] {
  return getArticles().slice(0, count);
}

/** Published curated reading/cooking paths, already sanitized by the server snapshot. */
export function getPlaylists(): ContentPlaylist[] {
  return snap().playlists ?? [];
}

export function getPlaylistBySlug(slug: string): ContentPlaylist | undefined {
  return getPlaylists().find((playlist) => playlist.slug === slug);
}

export function getRelatedArticles(recipe: RecipeFamily): Article[] {
  return recipe.related_article_ids
    .map((slug) => getArticleBySlug(slug))
    .filter((a): a is Article => Boolean(a));
}

export function getRelatedRecipes(article: Article): RecipeFamily[] {
  return article.related_recipe_ids
    .map((slug) => getRecipeBySlug(slug))
    .filter((r): r is RecipeFamily => Boolean(r));
}

/**
 * Product page «دستورهای مرتبط» — the recipes a product is paired with.
 * The product↔recipe relation is maintained BIDIRECTIONALLY by the admin
 * repository (product.relatedRecipeIds ↔ recipe.relatedProductIds).
 */
export function getProductRelatedRecipes(product: Product): RecipeFamily[] {
  return product.related_recipe_ids
    .map((slug) => getRecipeBySlug(slug))
    .filter((r): r is RecipeFamily => Boolean(r));
}

/**
 * Product page «محصولات مرتبط» — sibling products by explicit slug
 * (product.relatedProductIds; import + seed write it, admin editor next).
 * Published-only — the snapshot also carries drafts for the admin half.
 */
export function getRelatedProducts(product: Product): Product[] {
  return product.related_product_ids
    .map((slug) => getProductBySlug(slug))
    .filter((p): p is Product => Boolean(p) && p!.published);
}

/**
 * Recipe page «محصولات مرتبط» — the REVERSE side of the product↔recipe
 * relation: recipe.relatedProductIds is kept mirrored by the admin
 * repository (and the import engine). Published-only.
 */
export function getRelatedProductsForRecipe(recipe: RecipeFamily): Product[] {
  return recipe.related_product_ids
    .map((slug) => getProductBySlug(slug))
    .filter((p): p is Product => Boolean(p) && p!.published);
}

/**
 * All article tags with usage counts, sorted most-used first (ties: A->Z).
 * Feeds the /log tag filter chips and doubles as seed data for step-7 search.
 */
export function getArticleTags(): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const a of snap().articles) for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Recipe topic tags with usage counts, most-used first. */
export function getRecipeTags(): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const recipe of snap().recipes) for (const tag of recipe.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/* ------------------------------------------------------------------ */
/* Tags registry + PANTRY products (Postgres snapshots)                */
/* ------------------------------------------------------------------ */

export function getTags(): Tag[] {
  return snap().tags;
}

export function getTagBySlug(slug: string): Tag | undefined {
  return snap().tags.find((t) => t.slug === slug);
}

/**
 * Published-only content bundle for one tag - feeds the /tags/:slug page.
 * Articles are date-desc (same contract as /log).
 */
export function getTaggables(slug: string): {
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
} {
  return {
    recipes: getRecipes().filter((r) => r.tags.includes(slug)),
    articles: getArticles().filter((a) => a.tags.includes(slug)),
    products: getProducts().filter((p) => p.published && p.tags.includes(slug)),
  };
}

/**
 * Raw usage counts (incl. unpublished products) - feeds the admin's
 * "tag is in use" delete warning.
 */
export function getTagUsage(slug: string): {
  recipes: number;
  articles: number;
  products: number;
} {
  const { recipes, articles, products } = snap();
  return {
    recipes: recipes.filter((r) => r.tags.includes(slug)).length,
    articles: articles.filter((a) => a.tags.includes(slug)).length,
    products: products.filter((p) => p.tags.includes(slug)).length,
  };
}

/**
 * Normalized tag lookup across slug + both names - powers the editor
 * multi-select search and its create-on-type existence check.
 */
export function searchTags(query: string): Tag[] {
  const q = normalizeFa(query);
  if (!q) return [];
  return snap().tags.filter((t) =>
    [t.slug, t.name_fa, t.name_en].some((v) => normalizeFa(v).includes(q)),
  );
}

/** Published products, optionally filtered by world. Shop shelf contract. */
export function getProducts(vertical?: string): Product[] {
  const products = snap().products;
  const list = vertical ? products.filter((p) => p.vertical === vertical) : [...products];
  return list.filter((p) => p.published);
}

export function getProductBySlug(slug: string): Product | undefined {
  return snap().products.find((p) => p.slug === slug);
}

/**
 * Dice-key pick: one random variation, returned as a deep-link pair.
 * Pure client-side fun - called from click handlers only, never during
 * render, so SSR/hydration stay deterministic.
 * Undefined when there is no pickable variation (empty snapshot, or a
 * snapshot whose recipes have zero variations) — callers no-op safely.
 */
export function getRandomVariation(): { recipeSlug: string; variationSlug: string } | undefined {
  const recipes = snap().recipes;
  if (recipes.length === 0) return undefined;
  const recipe = recipes[Math.floor(Math.random() * recipes.length)];
  const variation = recipe.variations[Math.floor(Math.random() * recipe.variations.length)];
  if (!variation) return undefined;
  return { recipeSlug: recipe.slug, variationSlug: variation.slug };
}

export function getIngredient(id: string): Ingredient | undefined {
  return snap().ingredients.find((i) => i.id === id);
}

export function getIngredients(): Ingredient[] {
  return snap().ingredients;
}

/** Stable content stats (used by the about screen + future dashboards). */
export function getDataStats() {
  const { recipes, articles, ingredients, verticals } = snap();
  return {
    families: recipes.length,
    variations: recipes.reduce((n, r) => n + r.variations.length, 0),
    articles: articles.length,
    ingredients: ingredients.length,
    worlds: verticals.length,
  };
}

/* ------------------------------------------------------------------ */
/* Formula math needing the ingredient registry                        */
/* ------------------------------------------------------------------ */

/** Salt % of a formula (all items whose ingredient is a salt). */
export function formulaSalt(formula: Formula): number {
  return formula.items
    .filter((i) => getIngredient(i.ingredient)?.type === "salt")
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/* ------------------------------------------------------------------ */
/* Search (client-side for now - R4 plan: server /api/search-index)    */
/* ------------------------------------------------------------------ */

export function searchByte(query: string): SearchHit[] {
  if (!normalizeFa(query)) return [];
  const hits: SearchHit[] = [];
  const snapshot = snap();
  const ingredientsById = new Map(snapshot.ingredients.map((ingredient) => [ingredient.id, ingredient]));
  const tagsBySlug = new Map(snapshot.tags.map((tag) => [tag.slug, tag]));

  for (const recipe of snapshot.recipes) {
    if (matchesSearchTerms(recipeSearchText(recipe, ingredientsById, tagsBySlug), query)) {
      hits.push({
        type: "recipe",
        slug: recipe.slug,
        titleFa: recipe.title_fa,
        titleEn: recipe.title_en,
        excerptFa: recipe.description_fa,
        excerptEn: recipe.description_en,
      });
    }
    for (const variation of recipe.variations) {
      if (matchesSearchTerms([variation.slug, variation.name_fa, variation.name_en, variation.source].join(" "), query)) {
        hits.push({
          type: "variation",
          slug: variation.slug,
          recipeSlug: recipe.slug,
          titleFa: `${recipe.title_fa} — ${variation.name_fa}`,
          titleEn: `${recipe.title_en} — ${variation.name_en}`,
          excerptFa: recipe.description_fa,
          excerptEn: recipe.description_en,
        });
      }
    }
  }

  for (const article of snapshot.articles) {
    if (matchesSearchTerms(articleSearchText(article, tagsBySlug), query)) {
      hits.push({
        type: "article",
        slug: article.slug,
        titleFa: article.title_fa,
        titleEn: article.title_en,
        excerptFa: article.excerpt_fa,
        excerptEn: article.excerpt_en,
      });
    }
  }

  return hits;
}
