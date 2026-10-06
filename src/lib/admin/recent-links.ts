/**
 * recent-links.ts — Rail E9 Win 1: the dashboard "Recently edited" deep links.
 * Pure so the route contract is pinned without a DB or React: each kind maps
 * to its item editor (all three editors accept the SLUG — the [id] segment
 * value is resolved by getAdmin*ByRef, cuid ids resolve too).
 */
export type RecentKind = "recipe" | "article" | "product";

/** list segment for a kind ("recipe" → "recipes") */
export function recentListSegment(kind: RecentKind): string {
  return kind === "article" ? "articles" : `${kind}s`;
}

/** deep link into the item's editor (NOT its list) */
export function recentEditHref(kind: RecentKind, slug: string): string {
  return `/admin/${recentListSegment(kind)}/${encodeURIComponent(slug)}/edit`;
}
