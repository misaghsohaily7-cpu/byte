/**
 * ONT1 — MASTER-INGREDIENT ontology schemas (G3: one zod source, BOTH sides).
 *
 *   - WRITE: the /api/admin/ingredients routes safeParse payloads with
 *     IngredientOntologySchema; a violated field answers
 *     { error: "invalid_input", field: <name> } (recipes-route convention).
 *   - READ: nothing here re-validates DB scalars (they are typed columns);
 *     defaultGroupJson — the one Json blob — is passed through
 *     pruneDefaultGroups() by the repository before it is served or stored.
 *
 * G9: foodonId/gtin are OPTIONAL and never seeded — ontology mapping later
 * is plain data-entry. G10: nothing here accepts free text that pretends to
 * be a reference: verticalIds/allergenTagSlugs are existence-checked by the
 * repository (registry rows only), defaultGroup values are vocabulary-checked.
 */

import { z } from "zod";

/* patterns ------------------------------------------------------------ */
export const FOODON_RE = /^FOODON:\d{7}$/;
export const GTIN_RE = /^\d{8,14}$/;
export const DENSITY_MAX = 50; // g/ml — heaviest real ingredient ≪ this (honey 1.42)
export const SUBTITLE_MAX = 160;

/** PATCH/POST body slice for the ONT1 ingredient fields. */
export const IngredientOntologySchema = z.object({
  foodonId: z
    .string()
    .regex(FOODON_RE, "must match FOODON:#######")
    .nullable()
    .optional(),
  gtin: z
    .string()
    .regex(GTIN_RE, "must be 8–14 digits")
    .nullable()
    .optional(),
  densityGperMl: z
    .number()
    .positive("must be > 0")
    .max(DENSITY_MAX, `must be ≤ ${DENSITY_MAX}`)
    .nullable()
    .optional(),
  /** verticalId → builder-group token; values vocabulary-pruned server-side */
  defaultGroupJson: z
    .record(z.string().min(1).max(30), z.string().min(1).max(30))
    .nullable()
    .optional(),
  /** ingredient worlds (implicit IngredientVertical m2m) */
  verticalIds: z.array(z.string().min(1).max(30)).max(12).optional(),
  /** EU-14 allergen tag slugs — must exist in the `allergen` group (G10) */
  allergenTagSlugs: z.array(z.string().min(1).max(60)).max(20).optional(),
});
export type IngredientOntologyIn = z.infer<typeof IngredientOntologySchema>;

/** Vertical subtitle slice (G5 pair, ≤160 each). */
export const VerticalSubtitleSchema = z.object({
  subtitleFa: z.string().trim().max(SUBTITLE_MAX).nullable().optional(),
  subtitleEn: z.string().trim().max(SUBTITLE_MAX).nullable().optional(),
});

/** zod error → the first offending field name (route error shape helper). */
export function firstField(error: z.ZodError): string {
  return String(error.issues[0]?.path[0] ?? "body");
}

/**
 * Prune a stored/submitted default-group map: drop unknown vertical ids,
 * values outside that vertical's builder-group vocabulary, and
 * case/whitespace noise. Everything survives as canonical upper tokens.
 */
export function pruneDefaultGroups(
  raw: unknown,
  vocab: Record<string, string[]>,
): Record<string, string> {
  const parsed = z.record(z.string(), z.string()).safeParse(raw);
  if (!parsed.success) return {};
  const out: Record<string, string> = {};
  for (const [v, g] of Object.entries(parsed.data)) {
    const list = vocab[v];
    const token = g.trim().toUpperCase();
    if (list && token && list.includes(token)) out[v] = token;
  }
  return out;
}

/* --------------------------------------------------------------------- */
/* PURE projections (G3/G4) — repository mappers AND vitest share these.  */
/* --------------------------------------------------------------------- */

/** Ingredient m2m row → admin-flight fields (allergens = the allergen GROUP). */
export function projectIngredientOntology(row: {
  verticals: { id: string }[];
  tags: { slug: string; group: string | null }[];
}): { verticalIds: string[]; allergenTagSlugs: string[] } {
  return {
    verticalIds: row.verticals.map((v) => v.id).sort(),
    allergenTagSlugs: row.tags
      .filter((t) => t.group === "allergen")
      .map((t) => t.slug)
      .sort(),
  };
}

/** Vertical subtitle pair → public flight (null/empty sides are OMITTED). */
export function projectVerticalSubtitle(v: {
  subtitleFa?: string | null;
  subtitleEn?: string | null;
}): { subtitle_fa?: string; subtitle_en?: string } {
  const out: { subtitle_fa?: string; subtitle_en?: string } = {};
  if (v.subtitleFa) out.subtitle_fa = v.subtitleFa;
  if (v.subtitleEn) out.subtitle_en = v.subtitleEn;
  return out;
}
