import type { Article, ContentPlaylist, Formula, Ingredient, Product, RecipeFamily, Tag, Variation, Vertical } from "./types";
import { normalizeFa, resolveVerticalName, type SearchHit } from "./shared";
import { articleSearchText, matchesSearchTerms, recipeSearchText } from "@/lib/public-content-filters";
import { recipeMatchesVertical } from "@/lib/recipe-portions";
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


/** Immutable, request-local reader. Never stores another render's data. */
export function createContentReader(content: ContentSnapshot) {
  const snap = () => content;
  const verticalsById = new Map(content.verticals.map(v => [v.id, v]));
  const ingredientsById = new Map(content.ingredients.map(v => [v.id, v]));
  const tagsBySlug = new Map(content.tags.map(v => [v.slug, v]));
  const recipesBySlug = new Map(content.recipes.map(v => [v.slug, v]));
  const recipesById = new Map(content.recipes.filter((v) => v.id).map(v => [v.id!, v]));
  const articlesBySlug = new Map(content.articles.map(v => [v.slug, v]));
  const articlesById = new Map(content.articles.map(v => [v.id, v]));
  const productsBySlug = new Map(content.products.map(v => [v.slug, v]));
  const productsById = new Map(content.products.filter((v) => v.id).map(v => [v.id!, v]));
  /* ------------------------------------------------------------------ */
  /* Query helpers (pure, synchronous, read-only) - same contracts       */
  /* ------------------------------------------------------------------ */

  function getVerticals(): Vertical[] {
    return snap().verticals;
  }

  function getVertical(id: string): Vertical | undefined {
    return verticalsById.get(id);
  }

  /**
   * Rail F5 — bilingual vertical name fallback pipeline. Fallback order:
   * registry name (per language) → the registry name in the OTHER locale →
   * the raw id. Callers pass the user's lang so /log never shows a raw slug
   * when the snapshot has the vertical.
   */
  function getVerticalDisplayName(
    id: string,
    lang: "fa" | "en",
  ): string {
    const v = getVertical(id);
    return resolveVerticalName(id, v?.name_fa, v?.name_en, lang);
  }

  function getRecipes(vertical?: string): RecipeFamily[] {
    const recipes = snap().recipes;
    return vertical ? recipes.filter((r) => recipeMatchesVertical(r, vertical)) : [...recipes];
  }

  function getRecipeBySlug(slug: string): RecipeFamily | undefined {
    return recipesBySlug.get(slug) ?? recipesById.get(slug);
  }

  function getVariation(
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
  function getFeaturedRecipe(): RecipeFamily | undefined {
    const recipes = snap().recipes;
    return recipes.find((r) => r.featured) ?? recipes[0];
  }

  function getArticles(vertical?: string): Article[] {
    const articles = snap().articles;
    const list = vertical ? articles.filter((a) => a.vertical === vertical) : [...articles];
    return list.sort((a, b) => b.publish_date.localeCompare(a.publish_date));
  }

  function getArticleBySlug(slug: string): Article | undefined {
    return articlesBySlug.get(slug) ?? articlesById.get(slug);
  }

  function getLatestArticles(count: number): Article[] {
    return getArticles().slice(0, count);
  }

  /** Published curated reading/cooking paths, already sanitized by the server snapshot. */
  function getPlaylists(): ContentPlaylist[] {
    return snap().playlists ?? [];
  }

  function getPlaylistBySlug(slug: string): ContentPlaylist | undefined {
    return getPlaylists().find((playlist) => playlist.slug === slug);
  }

  function getRelatedArticles(recipe: RecipeFamily): Article[] {
    return recipe.related_article_ids
      .map((slug) => getArticleBySlug(slug))
      .filter((a): a is Article => Boolean(a));
  }

  function getRelatedRecipes(article: Article): RecipeFamily[] {
    return article.related_recipe_ids
      .map((slug) => getRecipeBySlug(slug))
      .filter((r): r is RecipeFamily => Boolean(r));
  }

  /**
   * Product page «دستورهای مرتبط» — the recipes a product is paired with.
   * The product↔recipe relation is maintained BIDIRECTIONALLY by the admin
   * repository (product.relatedRecipeIds ↔ recipe.relatedProductIds).
   */
  function getProductRelatedRecipes(product: Product): RecipeFamily[] {
    return product.related_recipe_ids
      .map((slug) => getRecipeBySlug(slug))
      .filter((r): r is RecipeFamily => Boolean(r));
  }

  /**
   * Product page «محصولات مرتبط» — sibling products by explicit slug
   * (product.relatedProductIds; import + seed write it, admin editor next).
   * Published-only — the snapshot also carries drafts for the admin half.
   */
  function getRelatedProducts(product: Product): Product[] {
    return product.related_product_ids
      .map((slug) => getProductBySlug(slug))
      .filter((p): p is Product => Boolean(p) && p!.published);
  }

  /**
   * Recipe page «محصولات مرتبط» — the REVERSE side of the product↔recipe
   * relation: recipe.relatedProductIds is kept mirrored by the admin
   * repository (and the import engine). Published-only.
   */
  function getRelatedProductsForRecipe(recipe: RecipeFamily): Product[] {
    return recipe.related_product_ids
      .map((slug) => getProductBySlug(slug))
      .filter((p): p is Product => Boolean(p) && p!.published);
  }

  /**
   * All article tags with usage counts, sorted most-used first (ties: A->Z).
   * Feeds the /log tag filter chips and doubles as seed data for step-7 search.
   */
  function getArticleTags(): Array<{ tag: string; count: number }> {
    const counts = new Map<string, number>();
    for (const a of snap().articles) for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  /** Recipe topic tags with usage counts, most-used first. */
  function getRecipeTags(): Array<{ tag: string; count: number }> {
    const counts = new Map<string, number>();
    for (const recipe of snap().recipes) for (const tag of recipe.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  /* ------------------------------------------------------------------ */
  /* Tags registry + PANTRY products (Postgres snapshots)                */
  /* ------------------------------------------------------------------ */

  function getTags(): Tag[] {
    return snap().tags;
  }

  function getTagBySlug(slug: string): Tag | undefined {
    return tagsBySlug.get(slug);
  }

  /**
   * Published-only content bundle for one tag - feeds the /tags/:slug page.
   * Articles are date-desc (same contract as /log).
   */
  function getTaggables(slug: string): {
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
  function getTagUsage(slug: string): {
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
  function searchTags(query: string): Tag[] {
    const q = normalizeFa(query);
    if (!q) return [];
    return snap().tags.filter((t) =>
      [t.slug, t.name_fa, t.name_en].some((v) => normalizeFa(v).includes(q)),
    );
  }

  /** Published products, optionally filtered by world. Shop shelf contract. */
  function getProducts(vertical?: string): Product[] {
    const products = snap().products;
    const list = vertical ? products.filter((p) => p.vertical === vertical) : [...products];
    return list.filter((p) => p.published);
  }

  function getProductBySlug(slug: string): Product | undefined {
    return productsBySlug.get(slug) ?? productsById.get(slug);
  }

  /**
   * Dice-key pick: one random variation, returned as a deep-link pair.
   * Pure client-side fun - called from click handlers only, never during
   * render, so SSR/hydration stay deterministic.
   * Undefined when there is no pickable variation (empty snapshot, or a
   * snapshot whose recipes have zero variations) — callers no-op safely.
   */
  function getRandomVariation(): { recipeSlug: string; variationSlug: string } | undefined {
    const recipes = snap().recipes;
    if (recipes.length === 0) return undefined;
    const recipe = recipes[Math.floor(Math.random() * recipes.length)];
    const variation = recipe.variations[Math.floor(Math.random() * recipe.variations.length)];
    if (!variation) return undefined;
    return { recipeSlug: recipe.slug, variationSlug: variation.slug };
  }

  function getIngredient(id: string): Ingredient | undefined {
    return ingredientsById.get(id);
  }

  function getIngredients(): Ingredient[] {
    return snap().ingredients;
  }

  /** Stable content stats (used by the about screen + future dashboards). */
  function getDataStats() {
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
  function formulaSalt(formula: Formula): number {
    return formula.items
      .filter((i) => getIngredient(i.ingredient)?.type === "salt")
      .reduce((sum, i) => sum + i.bakers_pct, 0);
  }

  /* ------------------------------------------------------------------ */
  /* Search (client-side for now - R4 plan: server /api/search-index)    */
  /* ------------------------------------------------------------------ */

  function buildSearchIndex(): Array<{ text: string; hit: SearchHit }> {
    const hits: Array<{ text: string; hit: SearchHit }> = [];
    const snapshot = snap();

    for (const recipe of snapshot.recipes) {
      {
        hits.push({ text: recipeSearchText(recipe, ingredientsById, tagsBySlug), hit: {
          type: "recipe",
          slug: recipe.slug,
          titleFa: recipe.title_fa,
          titleEn: recipe.title_en,
          excerptFa: recipe.description_fa,
          excerptEn: recipe.description_en,
        }});
      }
      for (const variation of recipe.variations) {
        {
          hits.push({ text: [variation.slug, variation.name_fa, variation.name_en, variation.source].join(" "), hit: {
            type: "variation",
            slug: variation.slug,
            recipeSlug: recipe.slug,
            titleFa: `${recipe.title_fa} — ${variation.name_fa}`,
            titleEn: `${recipe.title_en} — ${variation.name_en}`,
            excerptFa: recipe.description_fa,
            excerptEn: recipe.description_en,
          }});
        }
      }
    }

    for (const article of snapshot.articles) {
      {
        hits.push({ text: articleSearchText(article, tagsBySlug), hit: {
          type: "article",
          slug: article.slug,
          titleFa: article.title_fa,
          titleEn: article.title_en,
          excerptFa: article.excerpt_fa,
          excerptEn: article.excerpt_en,
        }});
      }
    }

    return hits;
  }

  // Construct searchable text once per immutable catalog, only if search is used.
  let searchIndex: ReturnType<typeof buildSearchIndex> | undefined;
  function searchByte(query: string): SearchHit[] {
    if (!normalizeFa(query)) return [];
    searchIndex ??= buildSearchIndex();
    return searchIndex.filter(entry => matchesSearchTerms(entry.text, query)).map(entry => entry.hit);
  }

  return { getVerticals, getVertical, getVerticalDisplayName, getRecipes, getRecipeBySlug, getVariation, getFeaturedRecipe, getArticles, getArticleBySlug, getLatestArticles, getPlaylists, getPlaylistBySlug, getRelatedArticles, getRelatedRecipes, getProductRelatedRecipes, getRelatedProducts, getRelatedProductsForRecipe, getArticleTags, getRecipeTags, getTags, getTagBySlug, getTaggables, getTagUsage, searchTags, getProducts, getProductBySlug, getRandomVariation, getIngredient, getIngredients, getDataStats, formulaSalt, searchByte };
}
