/**
 * influencer-access.ts (I2) — PURE routing/nav decisions for the creator
 * panel. Kept dependency-free so the allow-list and nav selection are
 * unit-tested without a session, middleware runtime or DB.
 *
 * ACCESS MODEL: admins have full panel access. Editors/staff are limited to
 * recipe authoring, their own thematic collections, and (when enabled) their creator studio. Creator-only
 * accounts may reach the creator home and recipe authoring surfaces. Legacy
 * `influencer` roles are supported until the DB migration runs.
 */

export const CREATOR_HOME = "/admin/creator";
export const EDITOR_HOME = "/creator/panel";
export const CREATOR_NAV_MODE = {
  admin: "admin",
  editor: "editor",
  creator: "creator",
} as const;
export type NavMode = (typeof CREATOR_NAV_MODE)[keyof typeof CREATOR_NAV_MODE];

/** Which sidebar deck a live role gets. */
export function navModeFor(role: string | null | undefined, creatorEnabled = false): NavMode {
  const panelRole = role === "admin" || role === "editor" || role === "staff";
  if (role === "influencer" || (creatorEnabled && !panelRole)) return "creator";
  if (role === "admin") return "admin";
  return "editor";
}

/**
 * Paths a non-admin author may open (the recipe EDITOR is reused; ownership
 * is enforced by the page/API, not here — this is only the routing allow-list):
 *   /admin/creator[/…]                     the creator home + its pages
 *   /admin/recipes/new                     create a recipe
 *   /admin/recipes/<ref>                   legacy redirect → the editor
 *   /admin/recipes/<ref>/edit              the family editor
 *   /admin/recipes/<ref>/<variation>/edit  the variation editor
 */
export function isCreatorAllowedPath(pathname: string): boolean {
  if (pathname === CREATOR_HOME || pathname.startsWith(`${CREATOR_HOME}/`)) return true;
  if (pathname === "/creator/panel" || pathname.startsWith("/creator/panel/")) return true;
  if (pathname === "/admin/recipes") return true;
  if (pathname === "/admin/recipes/new") return true;
  if (/^\/admin\/recipes\/[^/]+$/.test(pathname)) return true;
  if (/^\/admin\/recipes\/[^/]+\/edit$/.test(pathname)) return true;
  if (/^\/admin\/recipes\/[^/]+\/[^/]+\/edit$/.test(pathname)) return true;
  return false;
}

/** Editors may also manage their own thematic collections; API/repository
 * checks enforce ownership and only admins can publish them. */
export function isEditorAllowedPath(pathname: string): boolean {
  return (
    pathname === EDITOR_HOME ||
    pathname.startsWith(`${EDITOR_HOME}/`) ||
    pathname === "/editor/panel" ||
    pathname.startsWith("/editor/panel/") ||
    pathname === "/admin/editor" ||
    pathname.startsWith("/admin/editor/") ||
    isCreatorAllowedPath(pathname) ||
    pathname === "/admin/playlists"
  );
}

/**
 * The redirect a non-admin author should get for `pathname`, or null when the
 * path is allowed / the account has full panel access. Login + setup are always
 * allowed (they must be able to sign in).
 */
export function creatorOnlyRedirect(
  role: string | null | undefined,
  pathname: string,
  creatorEnabled = false,
): string | null {
  const admin = role === "admin";
  const editor = role === "editor" || role === "staff";
  const creatorOnly = role === "influencer" || (creatorEnabled && !admin && !editor);
  if (admin || (!editor && !creatorOnly)) return null;
  if (!pathname.startsWith("/admin")) return null;
  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) return null;
  if (pathname === "/admin/setup" || pathname.startsWith("/admin/setup/")) return null;
  if (editor && creatorEnabled && (pathname === CREATOR_HOME || pathname.startsWith(`${CREATOR_HOME}/`))) return null;
  if (editor && isEditorAllowedPath(pathname)) return null;
  if (creatorOnly && isCreatorAllowedPath(pathname)) return null;
  return creatorOnly ? CREATOR_HOME : EDITOR_HOME;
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
