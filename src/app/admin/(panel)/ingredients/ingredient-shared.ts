/**
 * ingredient-shared.ts — types + pure helpers for the INGREDIENTS manager
 * (R4b-2 / UI2 / UI4). Split from ingredients-client.tsx (Rail 10): the row
 * shapes, the registry `type` vocabulary, and the PATCH payload builder are
 * shared by the shell, the table, the dialog, and the tests — one place so
 * the contract cannot drift.
 */
import { toNumber } from "@/lib/bread-math";
import type { BulkOntologyOp } from "@/lib/admin/bulk-edit";

export type IngredientRow = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
  usageCount: number;
  /* ONT1 — master-ingredient ontology (admin flight only) */
  foodonId: string | null;
  gtin: string | null;
  densityGperMl: number | null;
  cupWeightG?: number | null;
  pieceWeightG?: number | null;
  defaultGroupJson: Record<string, string> | null;
  verticalIds: string[];
  allergenTagSlugs: string[];
  /* R2a — full facet-tag view for the vertical/tag filters */
  tagSlugs: string[];
  tagGroups: string[];
  /* ONT3b — the per-100 g panel + provenance (read-only display context;
     the editor writes through nutritionPer100 on save) */
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  nutritionSource: string | null;
  nutritionUpdatedAt: string | null;
};

/** Water factors matter only for bakery/pastry formula rows classified as LIQUIDS. */
export function usesDoughWaterFactor(row: Pick<IngredientRow, "verticalIds" | "defaultGroupJson">): boolean {
  return (row.verticalIds.includes("bakery") && row.defaultGroupJson?.bakery === "LIQUIDS") ||
    (row.verticalIds.includes("pastry") && row.defaultGroupJson?.pastry === "LIQUIDS");
}

export type VerticalOpt = { id: string; nameFa: string; nameEn: string };
export type TagOpt = { id: string; slug: string; nameFa: string; nameEn: string; group: string | null };

/* REG1a/b — the registry `type` column is OPEN; this is the vocabulary the
 * create/edit select offers. It must cover every type the seeds write
 * (prisma/seed-registry-p1.mjs, parts 1–2) or editing a seeded row would
 * silently retype it. Unknown values still RENDER (the chip prints the raw
 * string); this list is the editable set. */
export const TYPES = [
  "flour", "water", "salt", "leaven", "fat", "additive",
  "dairy", "egg", "fruit", "grain", "herb", "seed", "legume", "liquid",
  "nut", "produce", "protein", "spice", "sweetener", "other",
];

/** Dialog draft — ontology numbers as STRINGS ("" = null) for controlled inputs. */
export type EditDraft = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
  foodonId: string;
  gtin: string;
  density: string;
  cupWeight?: string;
  pieceWeight?: string;
  verticalIds: string[];
  allergenTagSlugs: string[];
  dietaryTagSlugs: string[];
  defaultGroups: Record<string, string>;
  /* UI2 — per-100 g panel as strings ("" = null/cleared) */
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  /* read-only context (never posted — drives the "affects N recipes" guard) */
  usageCount: number;
};

/** UI4 — the bulk draft (op fields, but required for the controlled bar). */
export type BulkBarDraft = Required<Pick<BulkOntologyOp, "verticalIds" | "groups" | "tagSlugs" | "overwrite">>;

/** UI2 — sandbox rows: created on-type in a builder with NO vertical.
 * Invisible to every vertical picker until promoted. */
export function needsMapping(row: { verticalIds: string[] }): boolean {
  return row.verticalIds.length === 0;
}

/** dietary chips are a facet of the full tagSlugs list — split them out for
 * the draft (allergens come pre-split from the ontology projection). */
export function toDraft(g: IngredientRow, dietarySlugs: Set<string>): EditDraft {
  return {
    id: g.id,
    nameFa: g.nameFa,
    nameEn: g.nameEn,
    type: g.type,
    waterFactor: g.waterFactor,
    unit: g.unit,
    foodonId: g.foodonId ?? "",
    gtin: g.gtin ?? "",
    density: g.densityGperMl == null ? "" : String(g.densityGperMl),
    cupWeight: g.cupWeightG == null ? "" : String(g.cupWeightG),
    pieceWeight: g.pieceWeightG == null ? "" : String(g.pieceWeightG),
    verticalIds: [...g.verticalIds],
    allergenTagSlugs: [...g.allergenTagSlugs],
    dietaryTagSlugs: g.tagSlugs.filter((s) => dietarySlugs.has(s)),
    defaultGroups: { ...(g.defaultGroupJson ?? {}) },
    kcal: g.caloriesPer100g == null ? "" : String(g.caloriesPer100g),
    protein: g.proteinPer100g == null ? "" : String(g.proteinPer100g),
    carbs: g.carbsPer100g == null ? "" : String(g.carbsPer100g),
    fat: g.fatPer100g == null ? "" : String(g.fatPer100g),
    fiber: g.fiberPer100g == null ? "" : String(g.fiberPer100g),
    usageCount: g.usageCount,
  };
}

/** "" → null, garbage → null (G1: an empty side means UNKNOWN, never 0) */
function numOrNull(s: string): number | null {
  const n = Number(s);
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
}

/**
 * UI2 — the PATCH body for edit AND promote (the promotion dialog IS the edit
 * dialog; the body must be identical). PURE so the contract is pinned: the
 * nutrition panel ships as numbers|null (an empty side CLEARS the column,
 * never writes 0), dietary tags ship alongside allergens, ontology strings
 * collapse "" → null.
 */
export function patchPayloadFromDraft(d: EditDraft) {
  return {
    nameFa: d.nameFa.trim(),
    nameEn: d.nameEn.trim(),
    type: d.type,
    waterFactor: d.waterFactor,
    unit: d.unit,
    foodonId: d.foodonId.trim() || null,
    gtin: d.gtin.trim() || null,
    densityGperMl: d.density.trim() === "" ? null : Number(d.density),
    cupWeightG: numOrNull(d.cupWeight ?? ""),
    pieceWeightG: numOrNull(d.pieceWeight ?? ""),
    verticalIds: d.verticalIds,
    allergenTagSlugs: d.allergenTagSlugs,
    dietaryTagSlugs: d.dietaryTagSlugs,
    defaultGroupJson: d.defaultGroups,
    nutritionPer100: {
      kcal: numOrNull(d.kcal),
      protein: numOrNull(d.protein),
      carbs: numOrNull(d.carbs),
      fat: numOrNull(d.fat),
      fiber: numOrNull(d.fiber),
    },
  };
}

export const toggleIn = (arr: string[], v: string): string[] =>
  arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

/* shared control styles for the dialog + create form */
export const inputCls = "h-9 rounded-base border-2 border-border bg-cream font-mono text-xs";
export const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";

/** the create-form draft (POST body built in the shell) */
export type CreateFormState = {
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: string;
  unit: string;
  density: string;
  cupWeight: string;
  pieceWeight: string;
};

export const EMPTY_CREATE: CreateFormState = {
  nameFa: "",
  nameEn: "",
  type: "flour",
  waterFactor: "1.0",
  unit: "g",
  density: "",
  cupWeight: "",
  pieceWeight: "",
};

/** create → POST body (the shell owns the fetch; the shape is pinned here) */
export function createPayloadFromState(s: CreateFormState) {
  return {
    nameFa: s.nameFa.trim(),
    nameEn: s.nameEn.trim() || undefined,
    type: s.type,
    waterFactor: toNumber(s.waterFactor),
    unit: s.unit.trim() || null,
    densityGperMl: numOrNull(s.density),
    cupWeightG: numOrNull(s.cupWeight),
    pieceWeightG: numOrNull(s.pieceWeight),
  };
}
