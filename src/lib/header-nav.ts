/**
 * header-nav.ts (D4) — PURE header helpers (no React/DOM): the primary nav
 * map, the active-route matcher, the admin-link role rule and the drawer
 * Escape intent. Shared by the header + drawer and unit-tested directly.
 */

export type PrimaryNavKey = "recipes" | "products" | "articles" | "club" | "tools";

export const PRIMARY_NAV: readonly { key: PrimaryNavKey; to: string }[] = [
  { key: "recipes", to: "/recipes" },
  { key: "products", to: "/shop" },
  { key: "articles", to: "/log" },
  { key: "club", to: "/club" },
  { key: "tools", to: "/tools" },
] as const;

/** Active-route rule per nav item (articles owns /log + /tags). */
export function isNavActive(key: PrimaryNavKey, pathname: string): boolean {
  switch (key) {
    case "recipes":
      return pathname === "/recipes" || pathname.startsWith("/recipes/");
    case "products":
      return pathname === "/shop" || pathname.startsWith("/shop/");
    case "articles":
      return pathname === "/log" || pathname.startsWith("/log/") || pathname.startsWith("/tags");
    case "club":
      return pathname === "/club" || pathname.startsWith("/club/");
    case "tools":
      return pathname === "/tools" || pathname.startsWith("/tools/");
  }
}

/**
 * The admin/panel square shows for panel roles AND creators (influencers).
 * Editors/staff/admin land on /admin; a creator lands on /admin/creator.
 */
export function showAdminLink(account: {
  role: string;
  isCreator?: boolean;
} | null | undefined): boolean {
  if (!account) return false;
  return account.role === "admin" || account.role === "editor" || account.role === "staff" || !!account.isCreator;
}

/** Where the admin square points (creators get the creator studio). */
export function adminHref(account: { role: string; isCreator?: boolean }): string {
  if (account.isCreator && account.role !== "admin" && account.role !== "editor" && account.role !== "staff") {
    return "/admin/creator";
  }
  return "/admin";
}

/** PURE drawer intent: Escape closes the mobile drawer. */
export function drawerEscapeIntent(key: string): "close" | null {
  return key === "Escape" ? "close" : null;
}
