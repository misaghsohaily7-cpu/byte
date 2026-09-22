/**
 * admin/ingredient-filter.ts — vertical-aware ingredient filtering (R2a).
 *
 * PURE (G4): no DB, no React, no request context. The admin ingredients
 * page and the Bread Builder picker both call these; the rules live HERE,
 * once (G2-style single behavior source for the picker question).
 *
 * The "shared" token is a SENTINEL (not a Vertical row): an ingredient
 * whose verticals list contains "shared" belongs to every world. The
 * repository (resolveOntology) validates verticalIds against real Vertical
 * rows, so today the sentinel appears only in curated/future data — the
 * filter still honors it, which is what makes the rule testable and the
 * picker honest: NOTHING irrelevant shows by default.
 */

export const SHARED = "shared";

/** The minimum an ingredient row must expose for these helpers. */
export interface VerticalAware {
  verticals: string[];
  nameFa?: string;
  nameEn?: string;
}

const norm = (s: string | undefined | null): string => (s ?? "").trim().toLowerCase();

/**
 * Keep only ingredients relevant to `vertical`:
 *   1. verticals includes the vertical           → INCLUDE
 *   2. verticals includes the "shared" sentinel  → INCLUDE
 *   3. otherwise                                 → EXCLUDE,
 *      except a non-empty `query` matching the ingredient's name (either
 *      locale) overrides the exclusion — the escape hatch for a
 *      misclassified row, never the default view.
 */
export function filterIngredientsForVertical<T extends VerticalAware>(
  ingredients: readonly T[],
  vertical: string,
  query?: string,
): T[] {
  const q = norm(query);
  const v = norm(vertical);
  return ingredients.filter((i) => {
    const vs = i.verticals.map(norm);
    if (vs.includes(v) || vs.includes(SHARED)) return true;
    if (q && (norm(i.nameFa).includes(q) || norm(i.nameEn).includes(q))) return true;
    return false;
  });
}

/** Relevance rank: direct vertical hit → shared sentinel → everything else.
 *  Exported for UI1 — the search uses it as the tiebreak INSIDE each match
 *  rank, so an in-world match always outranks an out-of-world one. */
export function verticalRelevance<T extends VerticalAware>(
  i: T,
  vertical: string,
): 0 | 1 | 2 {
  const vs = i.verticals.map(norm);
  if (vs.includes(norm(vertical))) return 0;
  if (vs.includes(SHARED)) return 1;
  return 2;
}

/**
 * Stable relevance ordering for the picker dropdown:
 *   1. exact vertical match first
 *   2. "shared" second
 *   3. alphabetical by nameFa inside each group
 */
export function sortByRelevance<T extends VerticalAware>(
  ingredients: readonly T[],
  vertical: string,
): T[] {
  return ingredients
    .map((i, idx) => ({ i, idx, rank: verticalRelevance(i, vertical) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        norm(a.i.nameFa).localeCompare(norm(b.i.nameFa)) ||
        a.idx - b.idx, // Array#sort stability is guaranteed, idx kept for clarity
    )
    .map((x) => x.i);
}

/**
 * Admin-page SHARED chip interpretation on REAL data (the sentinel cannot
 * be written through the repository's registry validation): an ingredient is
 * "shared across worlds" if it carries the sentinel OR is connected to
 * every existing vertical. Pure function of ids — no DB.
 */
export function isSharedAcrossWorlds(
  ingredient: { verticals: string[] },
  allVerticalIds: readonly string[],
): boolean {
  const vs = new Set(ingredient.verticals.map(norm));
  if (vs.has(SHARED)) return true;
  return allVerticalIds.length > 0 && allVerticalIds.every((v) => vs.has(norm(v)));
}
