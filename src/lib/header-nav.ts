/**
 * header-nav.ts (D4) — PURE header helpers (no React/DOM): the primary nav
 * map, the active-route matcher, the admin-link role rule and the drawer
 * Escape intent. Shared by the header + drawer and unit-tested directly.
 */

import type { Tag, Vertical } from "@/data/types";
import { resolveDiscoveryMenuEntries } from "@/lib/curated-discovery";
import { CALCULATORS, CALCULATOR_CATEGORIES, getCalculatorCategoryKey } from "@/lib/tools/calculator-registry";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { orderVerticals } from "@/lib/vertical-routes";

export type PrimaryNavKey = "recipes" | "products" | "articles" | "club" | "tools";

export interface HeaderSubmenuItem {
  key: string;
  href: string | null;
  label: string;
  verticalColor?: string;
  icon?: "recipes" | "products" | "articles" | "club" | "tools" | "about" | "contact";
  calculatorIcon?: CalculatorDefinition["icon"];
  status?: string;
  kind?: "item" | "heading";
}

const FEATURED_TOOL_SLUGS = [
  "pizza-dough",
  "bread-scaler",
  "coffee-ratio",
  "coffee-brew-timer",
  "ingredients-per-serving",
  "ingredient-unit-converter",
  "nutrition-from-ingredients",
] as const;

const VERTICAL_BASE_ROUTE: Record<"recipes" | "articles" | "products", string> = {
  recipes: "/recipes",
  articles: "/log",
  products: "/shop",
};

/** Compact set of featured live tools & kitchen guides for the desktop "In the Kitchen" popover. */
export function getFeaturedHeaderTools(isFa: boolean): HeaderSubmenuItem[] {
  const bySlug = new Map(CALCULATORS.map((tool) => [tool.slug, tool]));
  const items: HeaderSubmenuItem[] = [];
  for (const slug of FEATURED_TOOL_SLUGS) {
    const tool = bySlug.get(slug);
    if (!tool || tool.status !== "live") continue;
    items.push({
      key: tool.slug,
      href: `/tools/${tool.slug}`,
      label: isFa ? tool.nameFa : tool.nameEn,
      calculatorIcon: tool.icon,
    });
  }
  items.push({
    key: "production-workshop",
    href: "/tools/production",
    label: isFa ? "کارگاه هزینه و تولید" : "Production workshop",
    icon: "tools",
    status: "PRO",
  });
  return items;
}

export function getIngredientMenuItems(isFa: boolean): HeaderSubmenuItem[] {
  const list: Array<{ slug: string; fa: string; en: string }> = [
    { slug: "chicken", fa: "مرغ", en: "Chicken" },
    { slug: "beef", fa: "گوشت گاو", en: "Beef" },
    { slug: "rice", fa: "برنج", en: "Rice" },
    { slug: "pasta", fa: "پاستا", en: "Pasta" },
    { slug: "potato", fa: "سیب‌زمینی", en: "Potato" },
    { slug: "mushroom", fa: "قارچ", en: "Mushroom" },
    { slug: "chocolate", fa: "شکلات", en: "Chocolate" },
    { slug: "cheese", fa: "پنیر", en: "Cheese" },
  ];
  return list.map((tag) => ({
    key: `ing-${tag.slug}`,
    href: `/ingredients?tag=${tag.slug}`,
    label: isFa ? tag.fa : tag.en,
  }));
}

export interface DiscoveryMenuOptions {
  configuredSlugs?: readonly string[] | null;
  dbTags?: readonly Tag[];
  spotlightSlug?: string | null;
}

export function getOccasionMenuItems(
  isFa: boolean,
  options?: DiscoveryMenuOptions,
): HeaderSubmenuItem[] {
  const entries = resolveDiscoveryMenuEntries({
    kind: "occasion",
    configuredSlugs: options?.configuredSlugs,
    dbTags: options?.dbTags,
  });
  const spotlightSlug = options?.spotlightSlug?.trim().toLowerCase() || "";
  let ordered = entries;
  if (spotlightSlug) {
    const existing = entries.find((item) => item.slug === spotlightSlug);
    if (existing) {
      ordered = [existing, ...entries.filter((item) => item.slug !== spotlightSlug)];
    } else {
      const dbTag = options?.dbTags?.find((t) => t.slug.toLowerCase() === spotlightSlug);
      ordered = [
        {
          slug: spotlightSlug,
          fa: dbTag?.name_fa?.trim() || spotlightSlug,
          en: dbTag?.name_en?.trim() || spotlightSlug,
        },
        ...entries,
      ];
    }
  }
  return [
    ...ordered.map((tag) => ({
      key: `occ-${tag.slug}`,
      href: `/recipes?tagGroup=occasion&tag=${encodeURIComponent(tag.slug)}`,
      label: isFa ? tag.fa : tag.en,
      status: spotlightSlug && tag.slug === spotlightSlug ? (isFa ? "ویژه" : "Featured") : undefined,
    })),
    {
      key: "occ-playlists",
      href: "/playlists",
      label: isFa ? "مجموعه‌های موضوعی" : "Curated playlists",
    },
  ];
}

export function getCuisineMenuItems(
  isFa: boolean,
  options?: Pick<DiscoveryMenuOptions, "configuredSlugs" | "dbTags">,
): HeaderSubmenuItem[] {
  const entries = resolveDiscoveryMenuEntries({
    kind: "heritage",
    configuredSlugs: options?.configuredSlugs,
    dbTags: options?.dbTags,
  });
  return entries.map((tag) => ({
    key: `cui-${tag.slug}`,
    href: `/recipes?tagGroup=heritage&tag=${encodeURIComponent(tag.slug)}`,
    label: isFa ? tag.fa : tag.en,
  }));
}

export function getKitchenMenuItems(isFa: boolean): HeaderSubmenuItem[] {
  return [
    ...getFeaturedHeaderTools(isFa),
    {
      key: "kitchen-science",
      href: "/log?tag=food-science",
      label: isFa ? "علم غذا و آزمایش" : "Food science notes",
      icon: "articles",
    },
    {
      key: "kitchen-guides",
      href: "/log?tag=guide",
      label: isFa ? "راهنماهای آشپزخانه" : "Kitchen guides",
      icon: "articles",
    },
  ];
}

export function getCommunityMenuItems(isFa: boolean): HeaderSubmenuItem[] {
  return [
    { key: "partners", href: "/partners", label: isFa ? "همکاران و آشپزها" : "Partners", icon: "club" },
    { key: "playlists", href: "/playlists", label: isFa ? "مجموعه‌های منتخب" : "Playlists", icon: "recipes" },
    { key: "tags", href: "/tags", label: isFa ? "همهٔ برچسب‌ها" : "All tags", icon: "articles" },
    { key: "about", href: "/about", label: isFa ? "دربارهٔ ما" : "About us", icon: "about" },
    { key: "contact", href: "/contact", label: isFa ? "تماس با ما" : "Contact", icon: "contact" },
  ];
}

/** The same complete, bilingual menu data feeds desktop and mobile navigation. */
export function getHeaderSubmenuItems(
  key: PrimaryNavKey,
  isFa: boolean,
  verticals: Vertical[],
): HeaderSubmenuItem[] {
  const verticalItems = (currentSection: "recipes" | "articles" | "products"): HeaderSubmenuItem[] =>
    orderVerticals(verticals).map((vertical) => ({
      key: vertical.id,
      href: `${VERTICAL_BASE_ROUTE[currentSection]}?vertical=${vertical.id}`,
      label: isFa ? vertical.name_fa : vertical.name_en,
      verticalColor: vertical.color,
    }));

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
        ...CALCULATOR_CATEGORIES.flatMap((category) => [
          { key: `category-${category.key}`, href: null, label: isFa ? category.labelFa : category.labelEn, kind: "heading" as const },
          ...(category.key === "professional" ? [{ key: "production-workshop", href: "/tools/production", label: isFa ? "کارگاه هزینه و تولید · بایت حرفه‌ای" : "Costing & production workshop · BYTE Pro", icon: "tools" as const, status: "PRO" }] : []),
          ...CALCULATORS.filter((tool) => getCalculatorCategoryKey(tool) === category.key).map((tool) => ({
            key: tool.slug,
            href: tool.status === "live" ? `/tools/${tool.slug}` : null,
            label: isFa ? tool.nameFa : tool.nameEn,
            calculatorIcon: tool.icon,
            status: tool.status === "soon" ? (isFa ? "به‌زودی" : "Soon") : undefined,
          })),
        ]),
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
