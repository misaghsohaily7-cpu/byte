/**
 * bread-builder-shared.ts — types + constants for the legacy bakery builder
 * (pre-R2; split from bread-builder.tsx, Rail 11). The sibling extracted
 * builders (pastry/cooking/health/coffee/drinks) and the sandbox row import
 * these shapes from bread-builder.tsx, which re-exports them here — one
 * contract, cannot drift.
 */
import type { AdminRecipeFull } from "@/lib/repositories/recipes";

export type Variation = AdminRecipeFull["variations"][number] & { _formulaDirty?: boolean };
export type BuilderVariation = Variation;

/** Picker row — the registry fields the builder reads; R2a: verticalIds
 *  optional so create-on-type responses (no worlds yet) stay structural. */
export type PickerIngredient = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  verticalIds?: string[];
  /** R2b — vertical → default builder-group token (ONT1 curated data) */
  defaultGroups?: Record<string, string>;
  /** R2b-3 — registry density (g/ml), kitchen Σ-WEIGHT volume conversion */
  densityGperMl?: number | null;
  cupWeightG?: number | null;
  pieceWeightG?: number | null;
  /** R2b-4 — per-100g facts (null until ONT3) + EU-14 allergen slugs */
  caloriesPer100g?: number | null;
  proteinPer100g?: number | null;
  carbsPer100g?: number | null;
  fatPer100g?: number | null;
  tagSlugs?: string[];
  /** server-classified subset of tagSlugs with Tag.group === "allergen" */
  allergenTagSlugs?: string[];
};

export type RegistryBundle = {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  /** ONT1 — `group` rides the admin bundle (allergen multiselect source) */
  tags: { id: string; slug: string; nameFa: string; nameEn: string; group?: string | null }[];
  ingredients: PickerIngredient[];
  recipesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
  articlesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
  productsLight: { id: string; slug: string; nameFa: string; nameEn: string }[];
};

export type FormulaRow = AdminRecipeFull["variations"][number]["formula"][number];

/** Bread Builder groups (spec S1–S13) → registry ingredient types. */
export const GROUPS: { key: string; label: string; types: string[] }[] = [
  { key: "flours", label: "FLOURS · آردها", types: ["flour"] },
  { key: "liquids", label: "LIQUIDS · مایعات", types: ["water"] },
  { key: "leavening", label: "LEAVENING · ورزآورنده", types: ["leaven"] },
  { key: "salt", label: "SALT · نمک", types: ["salt"] },
  { key: "fats", label: "FATS · چربی‌ها", types: ["fat"] },
  { key: "sweeteners", label: "SWEETENERS · شیرین‌کننده", types: ["additive"] },
  { key: "addins", label: "ADD-INS · افزنی‌ها", types: ["additive"] },
];

export const numCls = "h-9 border-2 border-ink bg-cream font-mono text-sm";
export const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";
