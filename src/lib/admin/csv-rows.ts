/**
 * csv-rows.ts — Rail E9 Win 2: PURE row builders for the admin CSV exports.
 * Kept separate from the components so the column contract is unit-tested,
 * and separate from csv-export.ts so the generic encoder stays reusable.
 */
import type { CsvCell } from "@/lib/admin/csv-export";

export const RECIPE_CSV_HEADERS = [
  "titleFa",
  "slug",
  "vertical",
  "status",
  "calories",
  "updatedAt",
] as const;

export type RecipeCsvItem = {
  titleFa: string;
  slug: string;
  verticalNameEn: string;
  published: boolean;
  calories: number | null;
  updatedAt: string;
};

export function recipeCsvRows(items: RecipeCsvItem[]): CsvCell[][] {
  return items.map((r) => [
    r.titleFa,
    r.slug,
    r.verticalNameEn,
    r.published ? "published" : "draft",
    r.calories,
    r.updatedAt,
  ]);
}

export const INGREDIENT_CSV_HEADERS = [
  "nameFa",
  "nameEn",
  "type",
  "unit",
  "verticals",
  "tags",
  "kcalPer100",
  "usedInCount",
] as const;

export type IngredientCsvItem = {
  nameFa: string;
  nameEn: string;
  type: string;
  unit: string | null;
  verticalIds: string[];
  tagSlugs: string[];
  caloriesPer100g: number | null;
  usageCount: number;
};

export function ingredientCsvRows(items: IngredientCsvItem[]): CsvCell[][] {
  return items.map((i) => [
    i.nameFa,
    i.nameEn,
    i.type,
    i.unit,
    i.verticalIds.join(" "),
    i.tagSlugs.join(" "),
    i.caloriesPer100g,
    i.usageCount,
  ]);
}
