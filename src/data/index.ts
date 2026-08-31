import ui from "./ui.json";
import verticalsData from "./verticals.json";
import ingredientsData from "./ingredients.json";
import recipesData from "./recipes.json";
import articlesData from "./articles.json";
import tagsData from "./tags.json";
import productsData from "./products.json";
import labModulesData from "./lab-modules.json";
import type {
  Article,
  Formula,
  Ingredient,
  LabModule,
  Product,
  RecipeFamily,
  Tag,
  Variation,
  Vertical,
} from "./types";

export type {
  Article,
  Difficulty,
  Fermentation,
  FermentationType,
  Formula,
  FormulaItem,
  FormulaTarget,
  Ingredient,
  LabModule,
  Product,
  RecipeFamily,
  StepBlock,
  Tag,
  Variation,
  Vertical,
} from "./types";
// shared aliases
export type Bilingual = Record<string, unknown>;
export type Lang = "fa" | "en";

/**
 * BYTE data layer — the ONLY module allowed to touch JSON content files.
 * Swapping this file for a real database later must not change any UI code.
 *
 * Bilingual convention: every localizable field exists as `xxx_fa` / `xxx_en` pairs.
 * Persian (fa) is the default language of the product.
 */

export const UI = ui as unknown as Record<string, Record<string, unknown>>;
export const VERTICALS = verticalsData as unknown as Vertical[];
export const INGREDIENTS = ingredientsData as unknown as Ingredient[];
export const RECIPES = recipesData as unknown as RecipeFamily[];
export const ARTICLES = articlesData as unknown as Article[];
export const TAGS = tagsData as unknown as Tag[];
export const PRODUCTS = productsData as unknown as Product[];
export const LAB_MODULES = labModulesData as unknown as LabModule[];

/* ------------------------------------------------------------------ */
/* Bilingual field picking                                             */
/* ------------------------------------------------------------------ */

/**
 * Pick the `${field}_${lang}` value from a bilingual object.
 * Falls back: current lang → fa → en → empty string.
 */
export function pickField(obj: Bilingual, field: string, lang: Lang): string {
  const primary = obj[`${field}_${lang}`];
  if (typeof primary === "string" && primary.trim()) return primary;
  const fa = obj[`${field}_fa`];
  if (typeof fa === "string" && fa.trim()) return fa;
  const en = obj[`${field}_en`];
  if (typeof en === "string" && en.trim()) return en;
  return "";
}

/* ------------------------------------------------------------------ */
/* Persian-aware text normalization (search, step 7)                   */
/* ------------------------------------------------------------------ */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Normalize a string for Persian-aware search:
 * - Arabic yeh/keh → Persian yeh/kaf (ي→ی, ك→ک)
 * - strip ZWNJ (نیم‌فاصله)
 * - Persian (۰-۹) and Arabic-Indic (٠-٩) digits → Latin digits
 */
export function normalizeFa(input: string): string {
  return input
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, "")
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .toLowerCase()
    .trim();
}

/* ------------------------------------------------------------------ */
/* Query helpers (pure, synchronous, read-only)                        */
/* ------------------------------------------------------------------ */

export function getVerticals(): Vertical[] {
  return VERTICALS;
}

export function getVertical(id: string): Vertical | undefined {
  return VERTICALS.find((v) => v.id === id);
}

export function getRecipes(vertical?: string): RecipeFamily[] {
  return vertical ? RECIPES.filter((r) => r.vertical === vertical) : [...RECIPES];
}

export function getRecipeBySlug(slug: string): RecipeFamily | undefined {
  return RECIPES.find((r) => r.slug === slug);
}

export function getVariation(
  recipeSlug: string,
  variationSlug: string,
): { recipe: RecipeFamily; variation: Variation } | undefined {
  const recipe = getRecipeBySlug(recipeSlug);
  const variation = recipe?.variations.find((v) => v.slug === variationSlug);
  return recipe && variation ? { recipe, variation } : undefined;
}

export function getFeaturedRecipe(): RecipeFamily {
  return RECIPES.find((r) => r.featured) ?? RECIPES[0];
}

export function getArticles(vertical?: string): Article[] {
  const list = vertical ? ARTICLES.filter((a) => a.vertical === vertical) : [...ARTICLES];
  return list.sort((a, b) => b.publish_date.localeCompare(a.publish_date));
}

export function getArticleBySlug(slug: string): Article | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

export function getLatestArticles(count: number): Article[] {
  return getArticles().slice(0, count);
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
 * All article tags with usage counts, sorted most-used first (ties: A→Z).
 * Feeds the /log tag filter chips and doubles as seed data for step-7 search.
 */
export function getArticleTags(): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const a of ARTICLES) for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/* ------------------------------------------------------------------ */
/* Tags registry (tags.json) + PANTRY products (products.json)         */
/* ------------------------------------------------------------------ */

export function getTags(): Tag[] {
  return TAGS;
}

export function getTagBySlug(slug: string): Tag | undefined {
  return TAGS.find((t) => t.slug === slug);
}

/**
 * Published-only content bundle for one tag — feeds the /tags/:slug page.
 * Articles are date-desc (same contract as /log).
 */
export function getTaggables(slug: string): {
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
} {
  return {
    recipes: RECIPES.filter((r) => r.tags.includes(slug)),
    articles: getArticles().filter((a) => a.tags.includes(slug)),
    products: PRODUCTS.filter((p) => p.published && p.tags.includes(slug)),
  };
}

/**
 * Raw usage counts (incl. unpublished products) — feeds the admin's
 * "tag is in use" delete warning.
 */
export function getTagUsage(slug: string): {
  recipes: number;
  articles: number;
  products: number;
} {
  return {
    recipes: RECIPES.filter((r) => r.tags.includes(slug)).length,
    articles: ARTICLES.filter((a) => a.tags.includes(slug)).length,
    products: PRODUCTS.filter((p) => p.tags.includes(slug)).length,
  };
}

/**
 * Normalized tag lookup across slug + both names — powers the editor
 * multi-select search and its create-on-type existence check.
 */
export function searchTags(query: string): Tag[] {
  const q = normalizeFa(query);
  if (!q) return [];
  return TAGS.filter((t) =>
    [t.slug, t.name_fa, t.name_en].some((v) => normalizeFa(v).includes(q)),
  );
}

/** Published products, optionally filtered by world. Shop shelf contract. */
export function getProducts(vertical?: string): Product[] {
  const list = vertical ? PRODUCTS.filter((p) => p.vertical === vertical) : [...PRODUCTS];
  return list.filter((p) => p.published);
}

export function getProductBySlug(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug);
}

/** BYTE LAB hub cards — data-driven (lab-modules.json), in file order. */
export function getLabModules(): LabModule[] {
  return [...LAB_MODULES];
}

/**
 * Dice-key pick: one random variation, returned as a deep-link pair.
 * Pure client-side fun — called from click handlers only, never during render,
 * so SSR/hydration stay deterministic.
 */
export function getRandomVariation(): { recipeSlug: string; variationSlug: string } {
  const recipe = RECIPES[Math.floor(Math.random() * RECIPES.length)];
  const variation = recipe.variations[Math.floor(Math.random() * recipe.variations.length)];
  return { recipeSlug: recipe.slug, variationSlug: variation.slug };
}

export function getIngredient(id: string): Ingredient | undefined {
  return INGREDIENTS.find((i) => i.id === id);
}

/**
 * Reading-time estimate for an article, in whole minutes (min 1).
 * ~200 words per minute for both fa and en; rounds UP so an estimate
 * never undercuts the actual read.
 */
export function getReadingMinutes(article: Article, lang: Lang): number {
  const body = lang === "fa" ? article.body_fa : article.body_en;
  const words = body.join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Stable content stats (used by the foundation data check + future dashboards). */
export function getDataStats() {
  return {
    families: RECIPES.length,
    variations: RECIPES.reduce((n, r) => n + r.variations.length, 0),
    articles: ARTICLES.length,
    ingredients: INGREDIENTS.length,
    worlds: VERTICALS.length,
  };
}

/* ------------------------------------------------------------------ */
/* Formula math (baker's percentages → grams)                          */
/* ------------------------------------------------------------------ */

/** Total dough weight the formula targets, in grams. */
export function formulaTotalG(formula: Formula): number {
  return formula.target.pieces * formula.target.weight_per_piece_g;
}

/** Flour weight (total of all is_flour items' baker's pct = 100) in grams. */
export function formulaFlourG(formula: Formula): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (formulaTotalG(formula) * 100) / totalPct;
}

/** Grams for a single formula item, derived from its baker's percentage. */
export function itemGrams(formula: Formula, itemBakersPct: number): number {
  return (formulaFlourG(formula) * itemBakersPct) / 100;
}

/** Hydration % of a formula (sum of is_water items). */
export function formulaHydration(formula: Formula): number {
  return formula.items
    .filter((i) => i.is_water)
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/** Salt % of a formula (all items whose ingredient is a salt). */
export function formulaSalt(formula: Formula): number {
  return formula.items
    .filter((i) => getIngredient(i.ingredient)?.type === "salt")
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/**
 * Grams for every item when the FLOUR total is anchored at `flourG`.
 * (DOUGH.CALC "BY FLOUR" mode — the user dials a flour weight, everything
 * else follows the baker's percentages.)
 */
export function formulaRowsAtFlour(formula: Formula, flourG: number): number[] {
  return formula.items.map((item) => (flourG * item.bakers_pct) / 100);
}

/**
 * Flour weight that yields `totalG` of total dough for this formula.
 * (DOUGH.CALC "BY TOTAL"/"PIECES × WEIGHT" modes — invert the sum.)
 */
export function flourFromTotal(formula: Formula, totalG: number): number {
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  if (totalPct <= 0) return 0;
  return (totalG * 100) / totalPct;
}

/* ------------------------------------------------------------------ */
/* Search (full implementation lands with the /search page in step 7)  */
/* ------------------------------------------------------------------ */

export interface SearchHit {
  type: "recipe" | "variation" | "article";
  slug: string;
  /** recipe slug for variation hits (deep link target) */
  recipeSlug?: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
}

/** Localized registry names for tag slugs — enriches the search haystack. */
function tagSearchNames(slugs: string[]): string[] {
  return slugs.flatMap((s) => {
    const t = TAGS.find((x) => x.slug === s);
    return t ? [t.name_fa, t.name_en] : [];
  });
}

export function searchByte(query: string): SearchHit[] {
  const q = normalizeFa(query);
  if (!q) return [];
  const hits: SearchHit[] = [];

  for (const recipe of RECIPES) {
    const haystack = normalizeFa(
      [recipe.title_fa, recipe.title_en, recipe.description_fa, recipe.description_en, ...recipe.tags, ...tagSearchNames(recipe.tags)].join(" "),
    );
    if (haystack.includes(q)) {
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
      const vHay = normalizeFa(
        [variation.name_fa, variation.name_en, variation.source].join(" "),
      );
      if (vHay.includes(q)) {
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

  for (const article of ARTICLES) {
    const haystack = normalizeFa(
      [article.title_fa, article.title_en, article.excerpt_fa, article.excerpt_en, ...article.tags, ...tagSearchNames(article.tags), ...article.body_fa, ...article.body_en].join(" "),
    );
    if (haystack.includes(q)) {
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
