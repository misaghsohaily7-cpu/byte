import { db } from "@/lib/db";
import {
  computeRecipeNutrition,
  toCalorieSummary,
  type CalcMode,
  type NutritionFacts,
  type RecipeCalorieSummary,
  type RecipeNutrition,
} from "@/lib/recipe-nutrition";

/**
 * Public nutrition repository (UI5) — the ONLY place the server reads
 * ingredient nutrition/density for the PUBLIC recipe surfaces. Ingredient
 * nutrition is deliberately NOT on the public content mapper, so the pages
 * call these functions (server components; ISR-baked by revalidate: 60).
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
    targetPieces: true,
    targetWeightPerPieceG: true,
    items: {
      orderBy: { order: "asc" as const },
      select: { ingredientId: true, bakersPct: true, unit: true },
    },
  },
};

type FirstVariation = {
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
  return rows.map((r) => ({
    id: r.id,
    nameFa: r.nameFa,
    nameEn: r.nameEn,
    caloriesPer100g: r.caloriesPer100g,
    proteinPer100g: r.proteinPer100g,
    carbsPer100g: r.carbsPer100g,
    fatPer100g: r.fatPer100g,
    fiberPer100g: r.fiberPer100g,
    densityGperMl: r.densityGperMl,
  }));
}

function computeFor(
  variation: FirstVariation,
  servings: number,
  facts: NutritionFacts[],
): RecipeNutrition {
  return computeRecipeNutrition({
    measureMode: variation.measureMode as CalcMode,
    servings,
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
export async function getRecipeNutrition(slug: string): Promise<RecipeNutrition | null> {
  const recipe = await db.recipe.findFirst({
    where: { slug, published: true },
    select: { servings: true, variations: FIRST_VARIATION_SELECT },
  });
  const variation = recipe?.variations[0];
  if (!recipe || !variation) return null;
  const facts = await factsFor(variation.items.map((i) => i.ingredientId));
  return computeFor(variation, recipe.servings, facts);
}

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
 * Every published recipe → a compact badge summary. THREE queries total
 * (recipes, one batched facts read, then pure math per recipe) — the list
 * page stays within the SSR budget at any registry size.
 */
export async function getRecipeNutritionIndex(): Promise<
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
