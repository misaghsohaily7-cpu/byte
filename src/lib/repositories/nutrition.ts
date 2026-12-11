import { unstable_cache } from "next/cache";
import { cache } from "react";
import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";
import { effectiveServings } from "@/lib/recipe-portions";
import { PUBLIC_CONTENT_SNAPSHOT_TAG } from "@/lib/cache-tags";
import type { ContentAccessLevel } from "@/data/types";
import { resolveViewer } from "@/lib/membership";
import { canAccess } from "@/lib/recipe-visibility";
import {
  computeRecipeNutrition,
  summarizeFamilyNutrition,
  type CalcMode,
  type NutritionFacts,
  type RecipeFamilyCalorieSummary,
  type RecipeFamilyNutrition,
  type RecipeNutrition,
} from "@/lib/recipe-nutrition";
const PUBLIC_RECIPE_WHERE = { published: true, approvalStatus: "approved", OR: [{ partnerId: null }, { partner: { status: "approved" } }] };

/**
 * Public nutrition repository (UI5) — the ONLY place the server reads
 * ingredient nutrition/density for the PUBLIC recipe surfaces. Ingredient
 * nutrition is deliberately NOT on the public content mapper, so the pages
 * use these server-only functions; the directory index is cached separately.
 *
 * Families aggregate per-serving calories across published, accessible
 * variations. A variation detail keeps its own complete nutrition record.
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
  cupWeightG: true,
  pieceWeightG: true,
} as const;

const VARIATIONS_SELECT = {
  where: { published: true },
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  select: {
    slug: true,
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
    accessLevel: true,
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

type NutritionVariation = {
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
  cupWeightG: number | null;
  pieceWeightG: number | null;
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
    cupWeightG: r.cupWeightG,
    pieceWeightG: r.pieceWeightG,
  };
}

function computeFor(
  variation: NutritionVariation,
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

function variationFacts(
  variation: NutritionVariation,
  factsById: ReadonlyMap<string, NutritionFacts>,
): NutritionFacts[] {
  const seen = new Set<string>();
  const subset: NutritionFacts[] = [];
  for (const item of variation.items) {
    if (seen.has(item.ingredientId)) continue;
    seen.add(item.ingredientId);
    const fact = factsById.get(item.ingredientId);
    if (fact) subset.push(fact);
  }
  return subset;
}

/** One recipe (detail page) — null when the slug is unpublished/unknown. */
export const getRecipeNutrition = cache(async (slug: string, variationSlug?: string): Promise<RecipeNutrition | null> => {
  const viewer = await resolveViewer();
  return withMemoryCache(`nutrition-var:${viewer.accessLevel}:${slug}:${variationSlug ?? ""}`, 120_000, async () => {
    const recipe = await db.recipe.findFirst({
      where: { slug, ...PUBLIC_RECIPE_WHERE },
      select: { servings: true, accessLevel: true, variations: { ...FIRST_VARIATION_WITH_FACTS_SELECT, where: { published: true, ...(variationSlug ? { slug: variationSlug } : {}) } } },
    });
    const variation = recipe?.variations[0];
    if (!recipe || !variation) return null;
    if (!canAccess(recipe.accessLevel === "club" || recipe.accessLevel === "pro" ? recipe.accessLevel : "public", viewer.accessLevel)) return null;
    if (!canAccess(variation.accessLevel === "club" || variation.accessLevel === "pro" ? variation.accessLevel : "public", viewer.accessLevel)) return null;
    const facts = variation.items.map((item) => mapNutritionFact(item.ingredient));
    return computeFor(variation, recipe.servings, facts);
  });
});

function allowedLevels(accessLevel: ContentAccessLevel) {
  return accessLevel === "pro" ? ["public", "club", "pro"] : accessLevel === "club" ? ["public", "club"] : ["public"];
}

/** No paid formula enters a lower-access family's serialized nutrition. */
export const getRecipeFamilyNutrition = cache(async (slug: string): Promise<RecipeFamilyNutrition | null> => {
  const viewer = await resolveViewer();
  return withMemoryCache(`nutrition-family:${viewer.accessLevel}:${slug}`, 120_000, async () => {
    const allowed = allowedLevels(viewer.accessLevel);
    const recipe = await db.recipe.findFirst({
      where: { slug, ...PUBLIC_RECIPE_WHERE, accessLevel: { in: allowed } },
      select: {
        servings: true,
        _count: { select: { variations: { where: { published: true } } } },
        variations: { ...VARIATIONS_SELECT, where: { published: true, accessLevel: { in: allowed } } },
      },
    });
    if (!recipe) return null;
    const facts = await factsFor(recipe.variations.flatMap((v) => v.items.map((i) => i.ingredientId)));
    const factsById = new Map(facts.map((f) => [f.id, f]));
    return summarizeFamilyNutrition(recipe.variations.map((variation) => ({
      slug: variation.slug,
      nutrition: computeFor(variation, recipe.servings, variationFacts(variation, factsById)),
    })), recipe._count.variations);
  });
});

/**
 * Rail E8 — draft-tolerant sibling for the editor PREVIEW route: identical
 * math, but the published gate is dropped so a draft's calorie card renders
 * exactly as it will once published. Server-only; the preview route gates on
 * editor+ before calling.
 */
export async function getRecipePreviewNutrition(slug: string): Promise<RecipeFamilyNutrition | null> {
  const recipe = await db.recipe.findFirst({
    where: { slug },
    select: { servings: true, variations: { ...VARIATIONS_SELECT, where: {} } },
  });
  if (!recipe) return null;
  const facts = await factsFor(recipe.variations.flatMap((v) => v.items.map((i) => i.ingredientId)));
  const factsById = new Map(facts.map((f) => [f.id, f]));
  return summarizeFamilyNutrition(recipe.variations.map((variation) => ({
    slug: variation.slug,
    nutrition: computeFor(variation, recipe.servings, variationFacts(variation, factsById)),
  })));
}

/**
 * Every published recipe → a compact family range. A cold index uses TWO
 * queries total (recipes, one batched facts read, then pure math per recipe);
 * subsequent requests reuse the content-tagged Data Cache entry.
 */
async function buildRecipeNutritionIndexForAccess(accessLevel: ContentAccessLevel): Promise<
  Record<string, RecipeFamilyCalorieSummary>
> {
  const allowed = allowedLevels(accessLevel);
  const recipes = await db.recipe.findMany({
    // Keep the badge index on the same approval and partner-status contract
    // as the public catalog. Otherwise a published-but-unapproved draft could
    // leak its existence and nutrition in the listing's serialized payload.
    where: { ...PUBLIC_RECIPE_WHERE, accessLevel: { in: allowed } },
    select: {
      slug: true,
      servings: true,
      _count: { select: { variations: { where: { published: true } } } },
      variations: { ...VARIATIONS_SELECT, where: { published: true, accessLevel: { in: allowed } } },
    },
  });

  const allIds: string[] = [];
  for (const r of recipes) {
    for (const v of r.variations) {
      for (const it of v.items) allIds.push(it.ingredientId);
    }
  }
  const facts = await factsFor(allIds);
  const factsById = new Map(facts.map((f) => [f.id, f]));

  const index: Record<string, RecipeFamilyCalorieSummary> = {};
  for (const r of recipes) {
    index[r.slug] = summarizeFamilyNutrition(r.variations.map((variation) => ({
      slug: variation.slug,
      nutrition: computeFor(variation, r.servings, variationFacts(variation, factsById)),
    })), r._count.variations).summary;
  }
  return index;
}
/**
 * The badge index is public content derived from recipes and ingredients.
 * Reuse it across requests and invalidate it with the public content snapshot
 * whenever either side changes; the short TTL is a fallback for missed hooks.
 */
const getCachedRecipeNutritionIndex = unstable_cache(
  buildRecipeNutritionIndexForAccess,
  ["byte-recipe-nutrition-index-v3-family-range"],
  { revalidate: 60, tags: [PUBLIC_CONTENT_SNAPSHOT_TAG] },
);

export const getRecipeNutritionIndex = cache(async (): Promise<Record<string, RecipeFamilyCalorieSummary>> => {
  const viewer = await resolveViewer();
  return withMemoryCache(`nutrition-index:${viewer.accessLevel}`, 120_000, () =>
    getCachedRecipeNutritionIndex(viewer.accessLevel),
  );
});
