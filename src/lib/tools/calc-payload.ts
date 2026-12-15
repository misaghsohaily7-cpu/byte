/**
 * BYTE — CALC PAYLOAD (MEGA P3). SERVER-ONLY. The ONE place a calculator
 * page touches @/data: each selection shape maps to exactly one builder,
 * and the result is shipped to the shared engine as a plain serializable
 * payload (the engine itself stays DB-free and hydration-pure).
 *
 * Moved verbatim (logic-wise) from the old per-tool pages, so numbers and
 * the S1/UX2 gates are unchanged:
 *   family-variant → resolvePizzaFamilies over DOUGH_FAMILY_MAP recipes
 *   db-families    → published+approved recipes with ≥1 scalable variation
 *   flat "brew"    → related coffee recipes (top 3) for the rail
 *   flat "pasta"   → no payload (PASTA_DOUGHS is a static client import)
 */

import { getRecipeBySlug, getRecipes } from "@/data";
import { db } from "@/lib/db";
import { resolveViewer } from "@/lib/membership";
import { getNutritionPolicy, resolveCalorieGate } from "@/lib/nutrition-policy";
import { effectiveServings } from "@/lib/recipe-portions";
import { computeRecipeNutrition, type CalcMode, type NutritionFacts } from "@/lib/recipe-nutrition";
import type { CalculatorDefinition } from "./calculator-registry";
import {
  isScalableBakersVariation,
  resolvePizzaFamilies,
  type DoughDbFamily,
  type DoughDbPayload,
  type DoughDbVariation,
  type ResolvedPizzaFamily,
} from "./dough-source";
import type { ScalerRow } from "./bread-scaler-math";

export interface ScalerVariationPayload {
  slug: string;
  nameFa: string;
  nameEn: string;
  rows: ScalerRow[];
}

export interface ScalerRecipePayload {
  slug: string;
  titleFa: string;
  titleEn: string;
  /** UX2 — EVERY scalable baker's-mode variation (default: the first) */
  variations: ScalerVariationPayload[];
}

export interface RelatedRecipe {
  slug: string;
  title_fa: string;
  title_en: string;
  description_fa: string;
  description_en: string;
  image: string;
}

export interface ScheduleVariationPayload {
  slug: string;
  nameFa: string;
  nameEn: string;
  fermentationMin: number;
  fermentationType: string;
  temperatureC: number;
}

export interface ScheduleRecipePayload {
  slug: string;
  titleFa: string;
  titleEn: string;
  prepMin: number;
  cookMin: number;
  restMin: number;
  variations: ScheduleVariationPayload[];
}

export type CalcPayload =
  | { shape: "families"; families: ResolvedPizzaFamily[] }
  | { shape: "scalable"; recipes: ScalerRecipePayload[] }
  | { shape: "related"; related: RelatedRecipe[] }
  | { shape: "schedule-recipes"; recipes: ScheduleRecipePayload[] }
  | { shape: "unit-converter"; ingredients: ToolIngredientPayload[] }
  | { shape: "nutrition-tools"; ingredients: ToolIngredientPayload[]; recipes: ToolNutritionRecipePayload[] }
  | { shape: "none" };

export interface ToolIngredientPayload {
  id: string;
  nameFa: string;
  nameEn: string;
  densityGperMl: number | null;
  cupWeightG: number | null;
  pieceWeightG: number | null;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
}

export interface ToolNutritionRecipePayload {
  slug: string;
  titleFa: string;
  titleEn: string;
  variations: Array<{
    slug: string;
    nameFa: string;
    nameEn: string;
    servings: number | null;
    nutrition: {
      total: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; fiberG: number | null };
      perServing: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; fiberG: number | null } | null;
      coverage: { covered: number; total: number };
      skipped: Array<{ fa: string; en: string }>;
    };
  }>;
}

const TOOL_INGREDIENT_SELECT = {
  id: true, nameFa: true, nameEn: true, densityGperMl: true, cupWeightG: true, pieceWeightG: true,
  caloriesPer100g: true, proteinPer100g: true, carbsPer100g: true, fatPer100g: true, fiberPer100g: true,
} as const;

function mapToolIngredient(row: {
  id: string; nameFa: string; nameEn: string; densityGperMl: number | null; cupWeightG: number | null; pieceWeightG: number | null;
  caloriesPer100g: number | null; proteinPer100g: number | null; carbsPer100g: number | null; fatPer100g: number | null; fiberPer100g: number | null;
}): ToolIngredientPayload {
  return { ...row };
}

async function buildUnitConverterPayload(): Promise<ToolIngredientPayload[]> {
  const rows = await db.ingredient.findMany({
    where: { OR: [{ densityGperMl: { not: null } }, { cupWeightG: { not: null } }, { pieceWeightG: { not: null } }] },
    orderBy: [{ nameEn: "asc" }, { id: "asc" }],
    select: TOOL_INGREDIENT_SELECT,
  });
  return rows.map(mapToolIngredient);
}

async function buildNutritionRecipePayload(searchQuery = "", take = 30): Promise<ToolNutritionRecipePayload[]> {
  const [viewer, policy] = await Promise.all([resolveViewer(), getNutritionPolicy()]);
  const allowed = viewer.accessLevel === "pro" ? ["public", "club", "pro"] : viewer.accessLevel === "club" ? ["public", "club"] : ["public"];
  const query = searchQuery.trim().slice(0, 100);
  const recipeRows = await db.recipe.findMany({
    where: {
      published: true,
      approvalStatus: "approved",
      accessLevel: { in: allowed },
      AND: [
        { OR: [{ partnerId: null }, { partner: { status: "approved" } }] },
        { OR: [{ verticalId: "health" }, { secondaryVerticals: { some: { id: "health" } } }] },
        { variations: { some: { published: true, accessLevel: { in: allowed } } } },
        ...(query ? [{ OR: [{ titleFa: { contains: query, mode: "insensitive" as const } }, { titleEn: { contains: query, mode: "insensitive" as const } }, { slug: { contains: query, mode: "insensitive" as const } }] }] : []),
      ],
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(take, 1), 50),
    select: {
      slug: true,
      verticalId: true,
      secondaryVerticals: { select: { id: true } },
      titleFa: true,
      titleEn: true,
      accessLevel: true,
      servings: true,
      variations: {
        where: { published: true, accessLevel: { in: allowed } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          slug: true, nameFa: true, nameEn: true, accessLevel: true, measureMode: true,
          servings: true, targetPieces: true, targetWeightPerPieceG: true,
          items: {
            orderBy: { order: "asc" },
            select: {
              ingredientId: true, bakersPct: true, unit: true,
              ingredient: { select: TOOL_INGREDIENT_SELECT },
            },
          },
        },
      },
    },
  });
  return recipeRows
    .filter(
      (recipe) =>
        resolveCalorieGate({
          slug: recipe.slug,
          verticalId: recipe.verticalId,
          secondaryVerticalIds: recipe.secondaryVerticals.map((v) => v.id),
          viewerAccessLevel: viewer.accessLevel,
          policy,
        }) === "visible",
    )
    .flatMap((recipe): ToolNutritionRecipePayload[] => {
    const variations = recipe.variations.map((variation) => {
      const facts: NutritionFacts[] = variation.items.map(({ ingredient }) => ({
        id: ingredient.id, nameFa: ingredient.nameFa, nameEn: ingredient.nameEn,
        caloriesPer100g: ingredient.caloriesPer100g, proteinPer100g: ingredient.proteinPer100g,
        carbsPer100g: ingredient.carbsPer100g, fatPer100g: ingredient.fatPer100g, fiberPer100g: ingredient.fiberPer100g,
        densityGperMl: ingredient.densityGperMl, cupWeightG: ingredient.cupWeightG, pieceWeightG: ingredient.pieceWeightG,
      }));
      const nutrition = computeRecipeNutrition({
        measureMode: (variation.measureMode === "standard" || variation.measureMode === "ratio" ? variation.measureMode : "bakers") as CalcMode,
        servings: effectiveServings(variation, recipe),
        targetPieces: variation.targetPieces,
        targetWeightPerPieceG: variation.targetWeightPerPieceG,
        rows: variation.items.map((item) => ({ ingredientId: item.ingredientId, amount: item.bakersPct, unit: item.unit })),
        facts,
      });
      return {
        slug: variation.slug,
        nameFa: variation.nameFa,
        nameEn: variation.nameEn,
        servings: effectiveServings(variation, recipe) || null,
        nutrition: {
          total: {
            kcal: nutrition.macroCoverage.kcal.covered === nutrition.macroCoverage.kcal.total && nutrition.macroCoverage.kcal.total > 0 ? nutrition.kcal : null,
            proteinG: nutrition.proteinG,
            carbsG: nutrition.carbsG,
            fatG: nutrition.fatG,
            fiberG: nutrition.fiberG,
          },
          perServing: nutrition.perServing ? {
            kcal: nutrition.macroCoverage.kcal.covered === nutrition.macroCoverage.kcal.total && nutrition.macroCoverage.kcal.total > 0 ? nutrition.perServing.kcal : null,
            proteinG: nutrition.perServing.proteinG,
            carbsG: nutrition.perServing.carbsG,
            fatG: nutrition.perServing.fatG,
            fiberG: nutrition.perServing.fiberG,
          } : null,
          coverage: nutrition.coverage,
          skipped: [...new Set(variation.items.filter((item) => {
            const missingCaloriesOrMass = nutrition.skipped.some((entry) => entry.startsWith(`${item.ingredientId} (`));
            const ingredient = item.ingredient;
            const missingMacro = [ingredient.caloriesPer100g, ingredient.proteinPer100g, ingredient.carbsPer100g, ingredient.fatPer100g, ingredient.fiberPer100g].some((value) => value === null);
            return missingCaloriesOrMass || missingMacro;
          }).map((item) => item.ingredientId))].map((ingredientId) => {
            const ingredient = variation.items.find((item) => item.ingredientId === ingredientId)?.ingredient;
            return { fa: ingredient?.nameFa || "مادهٔ نامشخص", en: ingredient?.nameEn || "Unknown ingredient" };
          }),
        },
      };
    });
    return variations.length ? [{ slug: recipe.slug, titleFa: recipe.titleFa, titleEn: recipe.titleEn, variations }] : [];
  });
}

async function buildNutritionToolsPayload(): Promise<{ ingredients: ToolIngredientPayload[]; recipes: ToolNutritionRecipePayload[] }> {
  const [ingredientRows, recipes] = await Promise.all([
    db.ingredient.findMany({
      orderBy: [{ nameEn: "asc" }, { id: "asc" }],
      select: TOOL_INGREDIENT_SELECT,
    }),
    buildNutritionRecipePayload(),
  ]);
  return { ingredients: ingredientRows.map(mapToolIngredient), recipes };
}

/** Search only approved, published recipe variations the current viewer can access. */
export async function searchNutritionToolRecipes(query: string): Promise<ToolNutritionRecipePayload[]> {
  const normalized = query.trim().slice(0, 100);
  if (normalized.length < 2) return [];
  return buildNutritionRecipePayload(normalized, 30);
}

function nonNegative(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** Only public recipe titles and timing metadata are sent to this planner. */
async function buildScheduleRecipes(): Promise<ScheduleRecipePayload[]> {
  const recipes = await getRecipes();
  return recipes.flatMap((recipe) => {
    if (recipe.content_locked) return [];
    const variations = recipe.variations.flatMap((variation) => {
      if (variation.content_locked) return [];
      const hours = variation.fermentation?.time_h;
      if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0) return [];
      return [{
        slug: variation.slug,
        nameFa: variation.name_fa,
        nameEn: variation.name_en,
        fermentationMin: hours * 60,
        fermentationType: variation.fermentation.type,
        temperatureC: variation.fermentation.temp_c,
      }];
    });
    if (variations.length === 0) return [];
    return [{
      slug: recipe.slug,
      titleFa: recipe.title_fa,
      titleEn: recipe.title_en,
      prepMin: nonNegative(recipe.prep_min),
      cookMin: nonNegative(recipe.cook_min),
      restMin: nonNegative(recipe.rest_min),
      variations,
    }];
  });
}

/** Batch-load ingredient names in one query instead of N+1 getIngredient calls. */
async function loadIngredientNames(
  ids: Iterable<string>,
): Promise<Map<string, { nameFa: string; nameEn: string }>> {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  if (uniqueIds.length === 0) return new Map();
  const rows = await db.ingredient.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, nameFa: true, nameEn: true },
  });
  return new Map(rows.map((row) => [row.id, { nameFa: row.nameFa, nameEn: row.nameEn }]));
}

/** Pizza: per mapped family, ALL gated baker's-mode variations (DB wins). */
async function buildFamilies(familyMap: Record<string, string | null>): Promise<ResolvedPizzaFamily[]> {
  const entries = Object.entries(familyMap).filter((entry): entry is [string, string] => Boolean(entry[1]));
  const fetched = await Promise.all(
    entries.map(async ([familyKey, recipeSlug]) => ({
      familyKey,
      recipe: await getRecipeBySlug(recipeSlug),
    })),
  );

  const ingredientIds = new Set<string>();
  const resolvedRecipes = fetched.flatMap(({ familyKey, recipe }) => {
    if (!recipe) return [];
    const variations = recipe.variations.filter(isScalableBakersVariation);
    if (variations.length === 0) return [];
    for (const variation of variations) {
      for (const item of variation.formula.items) ingredientIds.add(item.ingredient);
    }
    return [{ familyKey, recipe, variations }];
  });

  const ingredientById = await loadIngredientNames(ingredientIds);
  const dbPayload: DoughDbPayload = {};

  for (const { familyKey, recipe, variations } of resolvedRecipes) {
    const mappedVariations: DoughDbVariation[] = variations.map((variation) => ({
      variationSlug: variation.slug,
      nameFa: variation.name_fa,
      nameEn: variation.name_en,
      rows: variation.formula.items.map((item) => {
        const ingredient = ingredientById.get(item.ingredient);
        return {
          key: item.ingredient,
          nameFa: ingredient ? ingredient.nameFa : item.ingredient,
          nameEn: ingredient ? ingredient.nameEn : item.ingredient,
          pct: item.bakers_pct,
          isFlour: !!item.is_flour,
          isWater: !!item.is_water,
        };
      }),
    }));

    const entry: DoughDbFamily = {
      recipeSlug: recipe.slug,
      recipeTitleFa: recipe.title_fa,
      recipeTitleEn: recipe.title_en,
      variations: mappedVariations,
    };
    dbPayload[familyKey] = entry;
  }

  return resolvePizzaFamilies(dbPayload);
}

/** Bread scaler: every published bakery recipe with ≥1 scalable variation. */
async function buildScalable(verticalFilter: string): Promise<ScalerRecipePayload[]> {
  const recipes = await getRecipes(verticalFilter);
  const ingredientIds = new Set<string>();
  const matched = recipes.flatMap((recipe) => {
    const variations = recipe.variations.filter(isScalableBakersVariation);
    if (variations.length === 0) return [];
    for (const variation of variations) {
      for (const item of variation.formula.items) ingredientIds.add(item.ingredient);
    }
    return [{ recipe, variations }];
  });

  const ingredientById = await loadIngredientNames(ingredientIds);

  return matched.map(({ recipe, variations }) => ({
    slug: recipe.slug,
    titleFa: recipe.title_fa,
    titleEn: recipe.title_en,
    variations: variations.map((variation) => ({
      slug: variation.slug,
      nameFa: variation.name_fa,
      nameEn: variation.name_en,
      rows: variation.formula.items.map((item) => {
        const ingredient = ingredientById.get(item.ingredient);
        return {
          nameFa: ingredient ? ingredient.nameFa : item.ingredient,
          nameEn: ingredient ? ingredient.nameEn : item.ingredient,
          pct: item.bakers_pct,
          isFlour: !!item.is_flour,
          isWater: !!item.is_water,
          unit: item.unit ?? "g",
        };
      }),
    })),
  }));
}

/** Coffee rail: top-3 gated coffee recipes (A.1 contract, unchanged). */
async function buildRelated(verticalFilter: string): Promise<RelatedRecipe[]> {
  const recipes = await getRecipes(verticalFilter);
  return recipes.slice(0, 3).map((r) => ({
    slug: r.slug,
    title_fa: r.title_fa,
    title_en: r.title_en,
    description_fa: r.description_fa,
    description_en: r.description_en,
    image: r.image,
  }));
}

export async function buildCalcPayload(def: CalculatorDefinition): Promise<CalcPayload> {
  if (def.mathKind === "unit-converter") return { shape: "unit-converter", ingredients: await buildUnitConverterPayload() };
  if (def.mathKind === "nutrition-from-ingredients") return { shape: "nutrition-tools", ...(await buildNutritionToolsPayload()) };
  switch (def.selection.shape) {
    case "family-variant":
      return { shape: "families", families: await buildFamilies(def.selection.familyMap) };
    case "db-families":
      return { shape: "scalable", recipes: await buildScalable(def.selection.verticalFilter) };
    case "flat":
      /* the brew rail needs published recipes; pasta needs nothing */
      if (def.selection.flat === "brew") {
        return { shape: "related", related: await buildRelated(def.vertical) };
      }
      return { shape: "none" };
    case "standalone":
      return { shape: "none" };
    case "schedule-recipes":
      return { shape: "schedule-recipes", recipes: await buildScheduleRecipes() };
  }
}
