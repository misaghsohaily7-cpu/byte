/**
 * admin/bulk-edit.ts — UI4 BULK EDIT of ingredient ontology (pure, G4).
 *
 * No DB, no React, no request context: the admin ingredients page and vitest
 * share these rules (mirrors the ingredient-filter.ts pattern — the single
 * behavior source for the picker question, here for the bulk question).
 *
 * CONSERVATIVE WRITE POLICY (owner-confirmed, G1/G10-safe):
 *   - verticals: ADDITIVE UNION — an existing world is never removed.
 *   - groups (defaultGroupJson): FILL-ONLY by default — an existing curated
 *     entry for a vertical is never overwritten unless `overwrite` is
 *     explicitly set. The merged map always passes through
 *     pruneDefaultGroups(vocab) (same normalization the repository applies).
 *   - tags: ADDITIVE (append + dedupe, never remove). Because the write path
 *     SETS the tag m2m from the two facet arrays (allergen + dietary), a row
 *     that carries tags OUTSIDE those facets cannot be tag-edited without
 *     dropping them — such rows are SKIPPED for the tag portion (reported
 *     honestly via `tagsSkipped`) while their verticals/groups still apply.
 */

import { pruneDefaultGroups } from "@/lib/schemas/ingredient";

export interface BulkRow {
  verticalIds: string[];
  /** = defaultGroupJson ?? {} (the editor's flat draft shape) */
  defaultGroups: Record<string, string>;
  /** the FULL facet tag list on the row (allergen + dietary + any others) */
  tagSlugs: string[];
}

export interface BulkOntologyOp {
  /** worlds to ADD (union) */
  verticalIds?: string[];
  /** verticalId → GROUP token, only meaningful for worlds the row ends up in */
  groups?: Record<string, string>;
  /** facet tag slugs to APPEND (allergen/dietary) */
  tagSlugs?: string[];
  /** opt-in: replace existing group entries instead of fill-only */
  overwrite?: boolean;
}

export interface BulkResult {
  verticalIds: string[];
  defaultGroupJson: Record<string, string>;
  /** present ONLY when the tag portion actually changes something */
  allergenTagSlugs?: string[];
  dietaryTagSlugs?: string[];
  /** the row carries non-facet tags → its tag m2m was left untouched */
  tagsSkipped: boolean;
}

/** Group every slug by the tag registry's `group` column. */
export function splitFacetTagSlugs(
  tagSlugs: readonly string[],
  groupBySlug: ReadonlyMap<string, string | null>,
): { allergen: string[]; dietary: string[]; other: string[] } {
  const allergen: string[] = [];
  const dietary: string[] = [];
  const other: string[] = [];
  for (const slug of tagSlugs) {
    const group = groupBySlug.get(slug);
    if (group === "allergen") allergen.push(slug);
    else if (group === "dietary") dietary.push(slug);
    else other.push(slug);
  }
  return { allergen, dietary, other };
}

const uniqSorted = (xs: readonly string[]): string[] =>
  [...new Set(xs.map((s) => s.trim()).filter(Boolean))].sort();

/**
 * Apply one bulk op to one row and return the PATCH body slice.
 * Reuses pruneDefaultGroups so nothing outside the vocabulary can be stored.
 */
export function applyBulkOntology(
  row: BulkRow,
  op: BulkOntologyOp,
  vocab: Record<string, string[]>,
  groupBySlug: ReadonlyMap<string, string | null>,
): BulkResult {
  /* worlds: additive union */
  const verticalIds = uniqSorted([...row.verticalIds, ...(op.verticalIds ?? [])]);

  /* groups: fill-only unless overwrite; only for worlds present after merge */
  const merged: Record<string, string> = { ...row.defaultGroups };
  for (const [v, g] of Object.entries(op.groups ?? {})) {
    if (!verticalIds.includes(v)) continue;
    if (op.overwrite || !merged[v]) merged[v] = g;
  }
  const defaultGroupJson = pruneDefaultGroups(merged, vocab);

  /* tags: facet-append; skip rows carrying non-facet tags (append-only truth) */
  const facets = splitFacetTagSlugs(row.tagSlugs, groupBySlug);
  let allergenTagSlugs: string[] | undefined;
  let dietaryTagSlugs: string[] | undefined;
  let tagsSkipped = false;

  if (op.tagSlugs && op.tagSlugs.length > 0) {
    if (facets.other.length > 0) {
      tagsSkipped = true;
    } else {
      const nextAllergen = uniqSorted([
        ...facets.allergen,
        ...op.tagSlugs.filter((s) => groupBySlug.get(s) === "allergen"),
      ]);
      const nextDietary = uniqSorted([
        ...facets.dietary,
        ...op.tagSlugs.filter((s) => groupBySlug.get(s) === "dietary"),
      ]);
      const changedAllergen = nextAllergen.join() !== uniqSorted(facets.allergen).join();
      const changedDietary = nextDietary.join() !== uniqSorted(facets.dietary).join();
      if (changedAllergen || changedDietary) {
        allergenTagSlugs = nextAllergen;
        dietaryTagSlugs = nextDietary;
      }
    }
  }

  return { verticalIds, defaultGroupJson, allergenTagSlugs, dietaryTagSlugs, tagsSkipped };
}

/** The PATCH body for a bulk result (only fields that exist are sent). */
export function bulkPayloadFromResult(r: BulkResult): Record<string, unknown> {
  const out: Record<string, unknown> = {
    verticalIds: r.verticalIds,
    defaultGroupJson: r.defaultGroupJson,
  };
  if (r.allergenTagSlugs) out.allergenTagSlugs = r.allergenTagSlugs;
  if (r.dietaryTagSlugs) out.dietaryTagSlugs = r.dietaryTagSlugs;
  return out;
}

/**
 * Builder-group vocabulary for the CHOSEN worlds only — the bulk bar renders
 * one group select per world that has a palette. Worlds without a vocabulary
 * (unknown ids) are excluded rather than offered a free-text group (G10).
 */
export function bulkGroupsForSelectedVerticals(
  verticalIds: readonly string[],
  vocab: Record<string, string[]>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const v of verticalIds) {
    if (vocab[v]?.length) out[v] = vocab[v];
  }
  return out;
}

/** True when the draft carries nothing to apply (Apply must stay disabled). */
export function isBulkOpEmpty(op: BulkOntologyOp): boolean {
  return (
    (op.verticalIds?.length ?? 0) === 0 &&
    Object.keys(op.groups ?? {}).length === 0 &&
    (op.tagSlugs?.length ?? 0) === 0
  );
}
