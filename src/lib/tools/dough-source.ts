/**
 * S1 — GLOBAL single-source-of-truth resolver for dough formulas.
 *
 * ONE module every dough tool goes through: each pizza preset key either
 * resolves to a LIVE recipe variation (published + approval-gated, first
 * baker's-mode variation with a flour row) or falls back to its static
 * preset. This kills preset-vs-DB drift permanently: when the admin edits
 * the avpn-traditional formula, /tools/pizza-dough follows the recipe —
 * and the bread-scaler math stays identical by construction (same rows,
 * same formula).
 *
 * Pure + serializable: the server page fetches the DB payload, passes it
 * through resolvePizzaDoughs(), and ships the resolved array to the client.
 * No React, no DB access here.
 */

import {
  PASTA_DOUGHS,
  PIZZA_DOUGHS,
  ingredientLabel,
  pizzaPresetRows,
  type BilingualName,
  type PastaPreset,
  type PizzaPreset,
} from "./dough-presets";

/* ------------------------------------------------------------------ */
/* Source map — the ONE place a preset key is bound to a DB variation  */
/* ------------------------------------------------------------------ */

export interface DoughSourceEntry {
  recipeSlug: string;
  variationSlug: string;
}

/**
 * pizza preset key → DB variation (or null = static preset only).
 * Adding a live source later = one line here; the tools follow.
 */
export const DOUGH_SOURCE_MAP: Record<string, DoughSourceEntry | null> = {
  chicago_deep_dish: null,
  cracker_thin: null,
  grilling: null,
  khorasan: null,
  master_no: null,
  master_yes: null,
  multigrain: null,
  napoletana: { recipeSlug: "napoletana-pizza", variationSlug: "avpn-traditional" },
  romana: null,
  sicilian_no: null,
  sicilian_yes: null,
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
  recipeSlug: string;
  variationNameFa: string;
  variationNameEn: string;
  /** UX1 — recipe titles for the shared RecipeJump card (optional) */
  recipeTitleFa?: string;
  recipeTitleEn?: string;
  rows: DoughDbRow[];
}

/** keyed by preset key — only mapped slugs are fetched, only these keys exist */
export type DoughDbPayload = Record<string, DoughDbVariation | undefined>;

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

export interface ResolvedPizzaDough {
  /** stable preset key (the tool's select value) */
  key: string;
  name: BilingualName;
  /** "db" = live recipe variation; "preset" = static fallback */
  source: "db" | "preset";
  /** db: the recipe slug (badge target); preset: the preset's optional slug */
  recipeSlug?: string;
  variationNameFa?: string;
  variationNameEn?: string;
  /** UX1 — recipe titles for the RecipeJump card (db: from payload; preset: preset name) */
  recipeTitleFa?: string;
  recipeTitleEn?: string;
  rows: ResolvedDoughRow[];
  /** 100 + Σ(all non-flour pcts) — generic, extra DB ingredients included */
  totalPercent: number;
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

function presetToDoughDbRows(preset: PizzaPreset): ResolvedDoughRow[] {
  return pizzaPresetRows(preset).map((r) => ({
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

function resolveOne(
  preset: PizzaPreset,
  dbVariation: DoughDbVariation | undefined,
): ResolvedPizzaDough {
  const entry = DOUGH_SOURCE_MAP[preset.key];
  const dbUsable =
    !!entry && !!dbVariation && dbVariation.rows.length > 0;
  if (dbUsable) {
    const rows = normalizeRows(dbVariation!.rows.map((r) => ({ ...r })));
    if (rows) {
      return {
        key: preset.key,
        name: {
          fa: dbVariation!.variationNameFa || preset.name.fa,
          en: dbVariation!.variationNameEn || preset.name.en,
        },
        source: "db",
        recipeSlug: entry!.recipeSlug,
        variationNameFa: dbVariation!.variationNameFa,
        variationNameEn: dbVariation!.variationNameEn,
        recipeTitleFa: dbVariation!.recipeTitleFa,
        recipeTitleEn: dbVariation!.recipeTitleEn,
        rows,
        totalPercent: rows.reduce((s, r) => s + r.pct, 0),
      };
    }
  }
  const rows = presetToDoughDbRows(preset);
  return {
    key: preset.key,
    name: preset.name,
    source: "preset",
    ...(preset.recipeSlug ? { recipeSlug: preset.recipeSlug } : {}),
    rows,
    totalPercent: rows.reduce((s, r) => s + r.pct, 0),
  };
}

/**
 * THE pizza entry point: for every preset key (in PIZZA_DOUGHS order) either
 * the live DB variation (mapped + baker's mode + flour row, flour normalized
 * to 100, ALL rows kept — milk/egg/malt extras included) or the static preset.
 */
export function resolvePizzaDoughs(dbPayload: DoughDbPayload): ResolvedPizzaDough[] {
  return PIZZA_DOUGHS.map((preset) => resolveOne(preset, dbPayload[preset.key]));
}

/** Pasta has no DB formulas yet — static, but exported from the same module so every dough tool has ONE entry point. */
export function resolvePastaDoughs(): PastaPreset[] {
  return PASTA_DOUGHS;
}

/* ------------------------------------------------------------------ */
/* Dev-only consistency check (no UI — debugging/reporting)            */
/* ------------------------------------------------------------------ */

export interface DoughSourceReport {
  key: string;
  source: "db" | "preset";
  recipeSlug?: string;
}

/** Same resolution logic, summarized. Call with the page's DB payload. */
export function listDoughSources(dbPayload: DoughDbPayload = {}): DoughSourceReport[] {
  return resolvePizzaDoughs(dbPayload).map((d) => ({
    key: d.key,
    source: d.source,
    ...(d.recipeSlug ? { recipeSlug: d.recipeSlug } : {}),
  }));
}
