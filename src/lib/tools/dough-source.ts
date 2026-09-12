/**
 * S1/UX2 — GLOBAL single-source-of-truth resolver for dough formulas,
 * on the site's Family→Variation model.
 *
 * ONE module every pizza tool surface goes through: each pizza FAMILY either
 * resolves to the LIVE recipe's baker's-mode variations (published +
 * approval-gated, flour normalized to Σ100, ALL rows kept) — the DB wins
 * ENTIRELY, so the recipe is the single source of truth — or falls back to
 * its static preset variants. When the admin edits a variation,
 * /tools/pizza-dough follows the recipe; the bread-scaler math stays
 * identical by construction (same gate, same rows).
 *
 * Pure + serializable: the server page fetches the DB payload, passes it
 * through resolvePizzaFamilies(), and ships the resolved families to the
 * client. No React, no DB access here.
 */

import {
  PASTA_DOUGHS,
  PIZZA_FAMILIES,
  ingredientLabel,
  pizzaPresetRows,
  type BilingualName,
  type PastaPreset,
  type PizzaFamilyPreset,
  type PizzaVariantPreset,
} from "./dough-presets";

/* ------------------------------------------------------------------ */
/* Source map — the ONE place a family key is bound to a recipe        */
/* ------------------------------------------------------------------ */

/**
 * UX2 — pizza family key → recipe slug (or null = static presets only).
 * The recipe's OWN baker's-mode variations become the family's variants;
 * adding a live source later = one line here, the tools follow.
 */
export const DOUGH_FAMILY_MAP: Record<string, string | null> = {
  chicago_deep_dish: null,
  cracker_thin: null,
  grilling: null,
  khorasan: null,
  master: null,
  multigrain: null,
  napoletana: "napoletana-pizza",
  romana: null,
  sicilian: null,
};

/* ------------------------------------------------------------------ */
/* DB payload shape (built by the server page from the data layer)     */
/* ------------------------------------------------------------------ */

export interface DoughDbRow {
  /** ingredient registry id (stable key; unknown ids fall back to it as label) */
  key: string;
  nameFa: string;
  nameEn: string;
  /** baker's % as stored (flour rows normalized to Σ100 at resolve time) */
  pct: number;
  isFlour: boolean;
  isWater: boolean;
}

export interface DoughDbVariation {
  /** the variation's own slug — the deep-link target under the recipe */
  variationSlug: string;
  nameFa: string;
  nameEn: string;
  rows: DoughDbRow[];
}

export interface DoughDbFamily {
  recipeSlug: string;
  recipeTitleFa: string;
  recipeTitleEn: string;
  /** already gated: baker's-mode variations with a usable flour row */
  variations: DoughDbVariation[];
}

/** keyed by family key — only mapped slugs are fetched, only these keys exist */
export type DoughDbPayload = Record<string, DoughDbFamily | undefined>;

/* ------------------------------------------------------------------ */
/* Resolved output (what the tools render)                             */
/* ------------------------------------------------------------------ */

export interface ResolvedDoughRow {
  key: string;
  nameFa: string;
  nameEn: string;
  /** baker's % — flour row(s) sum to exactly 100 */
  pct: number;
  isFlour: boolean;
  isWater: boolean;
}

export interface ResolvedPizzaVariant {
  /** stable variant key (db: the variation slug; preset: the variant key) */
  key: string;
  name: BilingualName;
  /** "db" = live recipe variation; "preset" = static fallback */
  source: "db" | "preset";
  /** db only — the variation slug for the deep link */
  variationSlug?: string;
  rows: ResolvedDoughRow[];
  /** 100 + Σ(all non-flour pcts) — generic, extra DB ingredients included */
  totalPercent: number;
}

export interface ResolvedPizzaFamily {
  /** stable family key (the tool's first select value) */
  key: string;
  name: BilingualName;
  /** set when the family is mapped to a recipe (even if DB data is missing) */
  recipeSlug?: string;
  recipeTitleFa?: string;
  recipeTitleEn?: string;
  variants: ResolvedPizzaVariant[];
}

/* ------------------------------------------------------------------ */
/* Variation gate (shared with the bread-scaler page — same contract)  */
/* ------------------------------------------------------------------ */

/** Structural slice of the public variation payload (@/data mapVariation). */
export interface ScorableVariation {
  measure_mode?: string;
  formula?: { items?: Array<{ ingredient: string; bakers_pct: number; is_flour?: boolean; is_water?: boolean }> } | null;
}

/**
 * Baker's-mode with a usable flour row? Note the byte-identical payload
 * convention: baker's-mode variations carry NO measure_mode at all — only
 * standard/ratio set it.
 */
export function isScalableBakersVariation(variation: ScorableVariation): boolean {
  if (variation.measure_mode === "standard" || variation.measure_mode === "ratio") return false;
  const items = variation.formula?.items ?? [];
  if (items.length === 0) return false;
  return items.some((i) => i.is_flour && i.bakers_pct > 0);
}

/* ------------------------------------------------------------------ */
/* Resolver                                                            */
/* ------------------------------------------------------------------ */

function presetVariantToRows(variant: PizzaVariantPreset): ResolvedDoughRow[] {
  return pizzaPresetRows(variant).map((r) => ({
    key: r.key,
    nameFa: r.nameFa ?? ingredientLabel(r.key).fa,
    nameEn: r.nameEn ?? ingredientLabel(r.key).en,
    pct: r.pct,
    isFlour: r.key === "flour",
    isWater: r.key === "water",
  }));
}

/** Normalize so the flour row(s) sum to exactly 100; keep row order. */
function normalizeRows(rows: ResolvedDoughRow[]): ResolvedDoughRow[] | null {
  const flourSum = rows.filter((r) => r.isFlour).reduce((s, r) => s + r.pct, 0);
  if (!(flourSum > 0)) return null;
  const scale = 100 / flourSum;
  return rows.map((r) => ({ ...r, pct: r.pct * scale }));
}

function presetVariants(family: PizzaFamilyPreset): ResolvedPizzaVariant[] {
  return family.variants.map((variant) => {
    const rows = presetVariantToRows(variant);
    return {
      key: variant.key,
      name: variant.name,
      source: "preset" as const,
      rows,
      totalPercent: rows.reduce((s, r) => s + r.pct, 0),
    };
  });
}

function resolveFamily(
  family: PizzaFamilyPreset,
  dbFamily: DoughDbFamily | undefined,
): ResolvedPizzaFamily {
  const recipeSlug = DOUGH_FAMILY_MAP[family.key] ?? null;

  /* DB wins ENTIRELY: mapped + payload present + at least one variation with
     rows that normalize (flour Σ>0) → the family's variants ARE the DB ones. */
  if (recipeSlug && dbFamily && dbFamily.recipeSlug === recipeSlug) {
    const variants: ResolvedPizzaVariant[] = [];
    for (const variation of dbFamily.variations) {
      if (variation.rows.length === 0) continue;
      const rows = normalizeRows(variation.rows.map((r) => ({ ...r })));
      if (!rows) continue;
      variants.push({
        key: variation.variationSlug,
        name: { fa: variation.nameFa || variation.variationSlug, en: variation.nameEn || variation.variationSlug },
        source: "db",
        variationSlug: variation.variationSlug,
        rows,
        totalPercent: rows.reduce((s, r) => s + r.pct, 0),
      });
    }
    if (variants.length > 0) {
      return {
        key: family.key,
        name: family.name,
        recipeSlug,
        recipeTitleFa: dbFamily.recipeTitleFa,
        recipeTitleEn: dbFamily.recipeTitleEn,
        variants,
      };
    }
  }

  return {
    key: family.key,
    name: family.name,
    ...(recipeSlug ? { recipeSlug } : {}),
    variants: presetVariants(family),
  };
}

/**
 * THE pizza entry point: for every family (in PIZZA_FAMILIES order) either
 * the live recipe variations (mapped + baker's mode + flour row, flour
 * normalized to 100, ALL rows kept — milk/egg/malt extras included) or the
 * static preset variants.
 */
export function resolvePizzaFamilies(dbPayload: DoughDbPayload = {}): ResolvedPizzaFamily[] {
  return PIZZA_FAMILIES.map((family) => resolveFamily(family, dbPayload[family.key]));
}

/**
 * UX2 — the ONE jump target builder: a DB-sourced variant deep-links to its
 * variation page; preset variants (and mapped families without live data)
 * return null — no card.
 */
export function buildRecipeHref(
  family: ResolvedPizzaFamily,
  variant: ResolvedPizzaVariant,
): string | null {
  if (variant.source !== "db" || !family.recipeSlug || !variant.variationSlug) return null;
  return `/recipes/${family.recipeSlug}/${variant.variationSlug}`;
}

/** Pasta has no DB formulas yet — static, but exported from the same module so every dough tool has ONE entry point. */
export function resolvePastaDoughs(): PastaPreset[] {
  return PASTA_DOUGHS;
}

/* ------------------------------------------------------------------ */
/* Dev-only consistency check (no UI — debugging/reporting)            */
/* ------------------------------------------------------------------ */

export interface DoughVariantSource {
  key: string;
  source: "db" | "preset";
}

export interface DoughFamilySourceReport {
  key: string;
  recipeSlug?: string;
  variants: DoughVariantSource[];
}

/** Same resolution logic, summarized at family granularity. */
export function listDoughSources(dbPayload: DoughDbPayload = {}): DoughFamilySourceReport[] {
  return resolvePizzaFamilies(dbPayload).map((family) => ({
    key: family.key,
    ...(family.recipeSlug ? { recipeSlug: family.recipeSlug } : {}),
    variants: family.variants.map((v) => ({ key: v.key, source: v.source })),
  }));
}
