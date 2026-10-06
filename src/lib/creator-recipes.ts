/**
 * creator-recipes.ts (I3) — PURE list helpers for the creator grid: the
 * verticals a creator actually has, the vertical filter, and the load-more
 * paging window. Extracted so the interactive bits are unit-tested without
 * a DOM.
 */

/** unique vertical ids in first-seen order (only worlds with recipes). */
export function creatorFilterVerticals(recipes: readonly { vertical: string }[]): string[] {
  const seen: string[] = [];
  for (const r of recipes) if (!seen.includes(r.vertical)) seen.push(r.vertical);
  return seen;
}

/** "all" passes everything; otherwise an exact vertical match. */
export function filterCreatorRecipes<T extends { vertical: string }>(
  recipes: readonly T[],
  vertical: string,
): T[] {
  return vertical === "all" ? [...recipes] : recipes.filter((r) => r.vertical === vertical);
}

/** the visible window: first `page * size` items (page is 1-based). */
export function pageSlice<T>(list: readonly T[], page: number, size: number): T[] {
  const n = Math.max(0, page) * Math.max(1, size);
  return list.slice(0, n);
}
