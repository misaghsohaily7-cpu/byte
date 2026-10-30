/**
 * preview-access.ts — Rail E8: the DRAFT-PREVIEW authorization matrix +
 * path helpers, pure so the security rules are testable without jsdom/DB.
 *
 * Preview is an EDITOR tool: an unauthenticated visitor is sent to the admin
 * login; any authenticated-but-not-panel role gets the retro 403 (nothing
 * about the draft leaks). Eligible panel/creator roles still pass the
 * authoritative recipe-owner guard before the draft is loaded.
 */
export type PreviewAccess = "allow" | "login" | "forbidden" | "not_found";

const PANEL_ROLES: ReadonlySet<string> = new Set(["admin", "editor", "staff"]);

export function previewAccessDecision(
  role: string | null | undefined,
  creatorEnabled = false,
): PreviewAccess {
  if (!role) return "login";
  return PANEL_ROLES.has(role) || creatorEnabled || role === "influencer" ? "allow" : "forbidden";
}

/** The public preview URL for a draft (query-free, own route namespace). */
export function previewRecipeHref(slug: string): string {
  return `/preview/recipes/${encodeURIComponent(slug)}`;
}

export function previewVariationHref(slug: string, variation: string): string {
  return `/preview/recipes/${encodeURIComponent(slug)}/${encodeURIComponent(variation)}`;
}

/** True for any /preview/* pathname — the proxy keys its no-store headers on this. */
export function isPreviewPath(pathname: string): boolean {
  return pathname === "/preview" || pathname.startsWith("/preview/");
}
