/**
 * influencer-access.ts (I2) — PURE routing/nav decisions for the creator
 * panel. Kept dependency-free so the allow-list and nav selection are
 * unit-tested without a session, middleware runtime or DB.
 *
 * ACCESS MODEL (locked): an influencer may ONLY reach the creator home and
 * the recipe authoring surfaces; every other /admin path is redirected to
 * /admin/creator. Editors/admins are unaffected (null redirect).
 */

export const CREATOR_HOME = "/admin/creator";
export const CREATOR_NAV_MODE = {
  admin: "admin",
  editor: "editor",
  influencer: "influencer",
} as const;
export type NavMode = (typeof CREATOR_NAV_MODE)[keyof typeof CREATOR_NAV_MODE];

/** Which sidebar deck a live role gets. */
export function navModeFor(role: string | null | undefined): NavMode {
  if (role === "influencer") return "influencer";
  if (role === "admin") return "admin";
  return "editor";
}

/**
 * Paths an influencer may open (the recipe EDITOR is reused; ownership is
 * enforced by the page/API, not here — this is only the routing allow-list):
 *   /admin/creator[/…]                     the creator home + its pages
 *   /admin/recipes/new                     create a recipe
 *   /admin/recipes/<ref>                   legacy redirect → the editor
 *   /admin/recipes/<ref>/edit              the family editor
 *   /admin/recipes/<ref>/<variation>/edit  the variation editor
 */
export function isInfluencerAllowedPath(pathname: string): boolean {
  if (pathname === CREATOR_HOME || pathname.startsWith(`${CREATOR_HOME}/`)) return true;
  if (pathname === "/admin/recipes/new") return true;
  if (/^\/admin\/recipes\/[^/]+$/.test(pathname)) return true;
  if (/^\/admin\/recipes\/[^/]+\/edit$/.test(pathname)) return true;
  if (/^\/admin\/recipes\/[^/]+\/[^/]+\/edit$/.test(pathname)) return true;
  return false;
}

/**
 * The redirect an influencer should get for `pathname`, or null when the
 * path is allowed / the role is not an influencer. Login + setup are always
 * allowed (they must be able to sign in).
 */
export function influencerRedirect(
  role: string | null | undefined,
  pathname: string,
): string | null {
  if (role !== "influencer") return null;
  if (!pathname.startsWith("/admin")) return null;
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) return null;
  if (pathname === "/admin/setup" || pathname.startsWith("/admin/setup/")) return null;
  if (isInfluencerAllowedPath(pathname)) return null;
  return CREATOR_HOME;
}

/**
 * I2 — the creator-facing status label for a recipe, derived purely from the
 * two existing columns (no new status enum): `published` + `approvalStatus`.
 */
export type CreatorStatus = "draft" | "awaiting_approval" | "published" | "rejected";

export function creatorRecipeStatus(recipe: {
  published: boolean;
  approvalStatus: string;
}): CreatorStatus {
  if (recipe.approvalStatus === "rejected") return "rejected";
  if (recipe.approvalStatus === "pending") return "awaiting_approval";
  if (recipe.published && recipe.approvalStatus === "approved") return "published";
  return "draft";
}

export type CreatorStats = {
  published: number;
  awaiting: number;
  drafts: number;
  rejected: number;
};

/** Tally a creator's recipes into the dashboard cards (PURE, one pass). */
export function creatorStats(
  items: readonly { published: boolean; approvalStatus: string }[],
): CreatorStats {
  const s: CreatorStats = { published: 0, awaiting: 0, drafts: 0, rejected: 0 };
  for (const item of items) {
    const status = creatorRecipeStatus(item);
    if (status === "published") s.published += 1;
    else if (status === "awaiting_approval") s.awaiting += 1;
    else if (status === "rejected") s.rejected += 1;
    else s.drafts += 1;
  }
  return s;
}
