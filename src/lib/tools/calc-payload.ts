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

import { getIngredient, getRecipeBySlug, getRecipes } from "@/data";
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

export type CalcPayload =
  | { shape: "families"; families: ResolvedPizzaFamily[] }
  | { shape: "scalable"; recipes: ScalerRecipePayload[] }
  | { shape: "related"; related: RelatedRecipe[] }
  | { shape: "none" };

/** Pizza: per mapped family, ALL gated baker's-mode variations (DB wins). */
async function buildFamilies(familyMap: Record<string, string | null>): Promise<ResolvedPizzaFamily[]> {
  const dbPayload: DoughDbPayload = {};

  for (const [familyKey, recipeSlug] of Object.entries(familyMap)) {
    if (!recipeSlug) continue;
    const recipe = await getRecipeBySlug(recipeSlug);
    if (!recipe) continue;

    const variations: DoughDbVariation[] = [];
    for (const variation of recipe.variations) {
      // S1 — shared gate: baker's mode + usable flour row
      if (!isScalableBakersVariation(variation)) continue;

      const rows = await Promise.all(
        variation.formula.items.map(async (item) => {
          const ingredient = await getIngredient(item.ingredient);
          return {
            key: item.ingredient,
            nameFa: ingredient ? ingredient.name_fa : item.ingredient,
            nameEn: ingredient ? ingredient.name_en : item.ingredient,
            pct: item.bakers_pct,
            isFlour: !!item.is_flour,
            isWater: !!item.is_water,
          };
        }),
      );

      variations.push({
        variationSlug: variation.slug,
        nameFa: variation.name_fa,
        nameEn: variation.name_en,
        rows,
      });
    }
    if (variations.length === 0) continue;

    const entry: DoughDbFamily = {
      recipeSlug: recipe.slug,
      recipeTitleFa: recipe.title_fa,
      recipeTitleEn: recipe.title_en,
      variations,
    };
    dbPayload[familyKey] = entry;
  }

  return resolvePizzaFamilies(dbPayload);
}

/** Bread scaler: every published bakery recipe with ≥1 scalable variation. */
async function buildScalable(verticalFilter: string): Promise<ScalerRecipePayload[]> {
  const recipes = await getRecipes(verticalFilter);
  const scalable: ScalerRecipePayload[] = [];

  for (const recipe of recipes) {
    const variations: ScalerVariationPayload[] = [];
    for (const variation of recipe.variations) {
      // S1 — shared resolver gate (same contract as pizza, same payload rules)
      if (!isScalableBakersVariation(variation)) continue;

      const rows = await Promise.all(
        variation.formula.items.map(async (item) => {
          const ingredient = await getIngredient(item.ingredient);
          return {
            nameFa: ingredient ? ingredient.name_fa : item.ingredient,
            nameEn: ingredient ? ingredient.name_en : item.ingredient,
            pct: item.bakers_pct,
            isFlour: !!item.is_flour,
            isWater: !!item.is_water,
            unit: item.unit ?? "g",
          };
        }),
      );

      variations.push({
        slug: variation.slug,
        nameFa: variation.name_fa,
        nameEn: variation.name_en,
        rows,
      });
    }
    if (variations.length === 0) continue;

    scalable.push({
      slug: recipe.slug,
      titleFa: recipe.title_fa,
      titleEn: recipe.title_en,
      variations,
    });
  }

  return scalable;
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
  }
}
