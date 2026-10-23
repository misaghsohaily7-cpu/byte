import { unstable_cache } from "next/cache";
import { cache } from "react";
import { db } from "@/lib/db";
import { effectiveServings } from "@/lib/recipe-portions";
import { PUBLIC_CONTENT_SNAPSHOT_TAG } from "@/lib/cache-tags";
import {
  computeRecipeNutrition,
  toCalorieSummary,
  type CalcMode,
  type NutritionFacts,
  type RecipeCalorieSummary,
  type RecipeNutrition,
} from "@/lib/recipe-nutrition";
const PUBLIC_RECIPE_WHERE = { published: true, approvalStatus: "approved", OR: [{ partnerId: null }, { partner: { status: "approved" } }] };

/**
 * Public nutrition repository (UI5) — the ONLY place the server reads
 * ingredient nutrition/density for the PUBLIC recipe surfaces. Ingredient
 * nutrition is deliberately NOT on the public content mapper, so the pages
 * use these server-only functions; the directory index is cached separately.
 *
 * Semantics mirrors the public family view: the DEFAULT variation is the
 * first by (createdAt, id) — the same one the JSON-LD/metadata describe.
 * Only PUBLISHED recipes are computed (unpublished slugs return null / are
 * absent from the index).
 */

/** The registry facts every computation needs. */
const FACT_SELECT = {
  id: true,
  nameFa: true,
  nameEn: true,
  caloriesPer100g: true,
  proteinPer100g: true,
  carbsPer100g: true,
  fatPer100g: true,
  fiberPer100g: true,
  densityGperMl: true,
} as const;

const FIRST_VARIATION_SELECT = {
  where: { published: true },
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  take: 1,
  select: {
    measureMode: true,
    servings: true,
    targetPieces: true,
    targetWeightPerPieceG: true,
    items: {
      orderBy: { order: "asc" as const },
      select: { ingredientId: true, bakersPct: true, unit: true },
    },
  },
};

const FIRST_VARIATION_WITH_FACTS_SELECT = {
  where: { published: true },
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  take: 1,
  select: {
    measureMode: true,
    servings: true,
    targetPieces: true,
    targetWeightPerPieceG: true,
    items: {
      orderBy: { order: "asc" as const },
      select: {
        ingredientId: true,
        bakersPct: true,
        unit: true,
        ingredient: { select: FACT_SELECT },
      },
    },
  },
};

type FirstVariation = {
  servings?: number | null;
  measureMode: string;
  targetPieces: number;
  targetWeightPerPieceG: number;
  items: { ingredientId: string; bakersPct: number; unit: string }[];
};

async function factsFor(ids: string[]): Promise<NutritionFacts[]> {
  if (ids.length === 0) return [];
  const rows = await db.ingredient.findMany({
    where: { id: { in: [...new Set(ids)] } },
    select: FACT_SELECT,
  });
  return rows.map(mapNutritionFact);
}

function mapNutritionFact(r: {
  id: string;
  nameFa: string;
  nameEn: string;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  densityGperMl: number | null;
}): NutritionFacts {
  return {
    id: r.id,
    nameFa: r.nameFa,
    nameEn: r.nameEn,
    caloriesPer100g: r.caloriesPer100g,
    proteinPer100g: r.proteinPer100g,
    carbsPer100g: r.carbsPer100g,
    fatPer100g: r.fatPer100g,
    fiberPer100g: r.fiberPer100g,
    densityGperMl: r.densityGperMl,
  };
}

function computeFor(
  variation: FirstVariation,
  servings: number,
  facts: NutritionFacts[],
): RecipeNutrition {
  return computeRecipeNutrition({
    measureMode: variation.measureMode as CalcMode,
    servings: effectiveServings(variation, { servings }),
    targetPieces: variation.targetPieces,
    targetWeightPerPieceG: variation.targetWeightPerPieceG,
    rows: variation.items.map((it) => ({
      ingredientId: it.ingredientId,
      amount: it.bakersPct,
      unit: it.unit,
    })),
    facts,
  });
}

/** One recipe (detail page) — null when the slug is unpublished/unknown. */
export const getRecipeNutrition = cache(async (slug: string, variationSlug?: string): Promise<RecipeNutrition | null> => {
  const recipe = await db.recipe.findFirst({
    where: { slug, ...PUBLIC_RECIPE_WHERE },
    select: { servings: true, variations: { ...FIRST_VARIATION_WITH_FACTS_SELECT, where: { published: true, ...(variationSlug ? { slug: variationSlug } : {}) } } },
  });
  const variation = recipe?.variations[0];
  if (!recipe || !variation) return null;
  const facts = variation.items.map((item) => mapNutritionFact(item.ingredient));
  return computeFor(variation, recipe.servings, facts);
});

/**
 * Rail E8 — draft-tolerant sibling for the editor PREVIEW route: identical
 * math, but the published gate is dropped so a draft's calorie card renders
 * exactly as it will once published. Server-only; the preview route gates on
 * editor+ before calling.
 */
export async function getRecipePreviewNutrition(slug: string): Promise<RecipeNutrition | null> {
  const recipe = await db.recipe.findFirst({
    where: { slug },
    select: { servings: true, variations: FIRST_VARIATION_SELECT },
  });
  const variation = recipe?.variations[0];
  if (!recipe || !variation) return null;
  const facts = await factsFor(variation.items.map((i) => i.ingredientId));
  return computeFor(variation, recipe.servings, facts);
}

/**
 * Every published recipe → a compact badge summary. A cold index uses THREE
 * queries total (recipes, one batched facts read, then pure math per recipe);
 * subsequent requests reuse the content-tagged Data Cache entry.
 */
async function buildRecipeNutritionIndex(): Promise<
  Record<string, RecipeCalorieSummary>
> {
  const recipes = await db.recipe.findMany({
    where: { published: true },
    select: {
      slug: true,
      servings: true,
      prepMin: true,
      cookMin: true,
      variations: FIRST_VARIATION_SELECT,
    },
  });

  const allIds: string[] = [];
  for (const r of recipes) {
    for (const it of r.variations[0]?.items ?? []) allIds.push(it.ingredientId);
  }
  const facts = await factsFor(allIds);

  const index: Record<string, RecipeCalorieSummary> = {};
  for (const r of recipes) {
    const variation = r.variations[0];
    if (!variation) continue;
    const nutrition = computeFor(variation, r.servings, facts);
    index[r.slug] = toCalorieSummary(nutrition, r.prepMin + r.cookMin);
  }
  return index;
}
/**
 * The badge index is public content derived from recipes and ingredients.
 * Reuse it across requests and invalidate it with the public content snapshot
 * whenever either side changes; the short TTL is a fallback for missed hooks.
 */
export const getRecipeNutritionIndex = unstable_cache(
  buildRecipeNutritionIndex,
  ["byte-recipe-nutrition-index-v1"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);
