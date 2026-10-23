/**
 * header-nav.ts (D4) — PURE header helpers (no React/DOM): the primary nav
 * map, the active-route matcher, the admin-link role rule and the drawer
 * Escape intent. Shared by the header + drawer and unit-tested directly.
 */

import type { Vertical } from "@/data/types";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";

export type PrimaryNavKey = "recipes" | "products" | "articles" | "club" | "tools";

export interface HeaderSubmenuItem {
  key: string;
  href: string | null;
  label: string;
  verticalColor?: string;
  icon?: "recipes" | "products" | "articles" | "club" | "tools" | "about" | "contact";
  calculatorIcon?: CalculatorDefinition["icon"];
  status?: string;
  children?: HeaderSubmenuItem[];
}

/** The same complete, bilingual menu data feeds desktop and mobile navigation. */
export function getHeaderSubmenuItems(
  key: PrimaryNavKey,
  isFa: boolean,
  verticals: Vertical[],
): HeaderSubmenuItem[] {
  const verticalItems = (currentSection: "recipes" | "articles" | "products"): HeaderSubmenuItem[] =>
    orderVerticals(verticals).map((vertical) => {
      const name = isFa ? vertical.name_fa : vertical.name_en;
      const sectionLinks = {
        recipes: {
          href: `/recipes?vertical=${encodeURIComponent(vertical.id)}`,
          label: isFa ? `دستورهای ${name}` : `${name} recipes`,
          icon: "recipes" as const,
        },
        articles: {
          href: `/log?vertical=${encodeURIComponent(vertical.id)}`,
          label: isFa ? `مقاله‌های ${name}` : `${name} articles`,
          icon: "articles" as const,
        },
        products: {
          href: `/shop?vertical=${encodeURIComponent(vertical.id)}`,
          label: isFa ? `محصولات ${name}` : `${name} products`,
          icon: "products" as const,
        },
      };
      const order = [currentSection, ...(["recipes", "articles", "products"] as const).filter((section) => section !== currentSection)];

      return {
        key: vertical.id,
        href: verticalPageHref(vertical.id),
        label: name,
        verticalColor: vertical.color,
        children: order.map((section) => ({ key: `${vertical.id}-${section}`, ...sectionLinks[section] })),
      };
    });

  switch (key) {
    case "recipes":
      return [
        { key: "all-recipes", href: "/recipes", label: isFa ? "همهٔ دستورها" : "All recipes", icon: "recipes" },
        ...verticalItems("recipes"),
      ];
    case "articles":
      return [
        { key: "all-articles", href: "/log", label: isFa ? "همهٔ مقاله‌ها" : "All articles", icon: "articles" },
        ...verticalItems("articles"),
      ];
    case "products":
      return [
        { key: "all-products", href: "/shop", label: isFa ? "همهٔ محصولات" : "All products", icon: "products" },
        ...verticalItems("products"),
      ];
    case "club":
      return [
        { key: "club-about", href: "/club", label: isFa ? "بایت کلاب چیست؟" : "What is BYTE Club?", icon: "club" },
        { key: "club-membership", href: "/club#membership", label: isFa ? "عضویت" : "Membership", icon: "club" },
      ];
    case "tools":
      return [
        { key: "all-tools", href: "/tools", label: isFa ? "همهٔ ابزارها" : "All tools", icon: "tools" },
        ...CALCULATORS.map((tool) => ({
          key: tool.slug,
          href: tool.status === "live" ? `/tools/${tool.slug}` : null,
          label: isFa ? tool.nameFa : tool.nameEn,
          calculatorIcon: tool.icon,
          status: tool.status === "soon" ? (isFa ? "به‌زودی" : "Soon") : undefined,
        })),
      ];
  }
}

export const PRIMARY_NAV: readonly { key: PrimaryNavKey; to: string }[] = [
  { key: "recipes", to: "/recipes" },
  { key: "articles", to: "/log" },
  { key: "products", to: "/shop" },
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
