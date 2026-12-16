"use client";

import { memo, useMemo, useState } from "react";
import Link from "next/link";
import { ChefHat, Compass, Dices, Film, Globe2, ListVideo, LogOut, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, useContent } from "@/data/client";
import { AccountRow } from "@/components/layout/account-menu";
import { accountDestinations, type AccountView } from "@/lib/account-nav";
import { CartLink } from "@/components/layout/cart-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { toPersianDigits } from "@/lib/design/numbers";
import {
  adminHref,
  getCommunityMenuItems,
  getCuisineMenuItems,
  getHeaderSubmenuItems,
  getIngredientMenuItems,
  getKitchenMenuItems,
  getOccasionMenuItems,
  isNavActive,
  showAdminLink,
  type HeaderSubmenuItem,
} from "@/lib/header-nav";
import type { DiscoveryConfig, OccasionSpotlightConfig } from "@/lib/site-config";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  account?: AccountView | null;
  discovery?: DiscoveryConfig;
  occasionSpotlight?: OccasionSpotlightConfig;
}

type DrawerMenuKey =
  | "recipes"
  | "ingredients"
  | "occasions"
  | "cuisines"
  | "kitchen"
  | "articles"
  | "products"
  | "community";

interface DrawerMenuGroup {
  key: DrawerMenuKey;
  label: string;
  active: boolean;
  items: HeaderSubmenuItem[];
  footerCta: { href: string; label: string };
}

const NAV_ICONS: Record<DrawerMenuKey, ByteIconName> = {
  recipes: "recipes",
  ingredients: "search",
  occasions: "favorites",
  cuisines: "home",
  kitchen: "tools",
  articles: "articles",
  products: "shop",
  community: "club",
};

const SUBMENU_ICONS: Record<NonNullable<HeaderSubmenuItem["icon"]>, ByteIconName> = {
  recipes: "recipes",
  products: "shop",
  articles: "articles",
  club: "club",
  tools: "tools",
  about: "about",
  contact: "contact",
};

function renderGroupIcon(key: DrawerMenuKey) {
  switch (key) {
    case "ingredients":
      return <Compass className="size-5 shrink-0 text-brand-deep" aria-hidden />;
    case "occasions":
      return <ListVideo className="size-5 shrink-0 text-brand-deep" aria-hidden />;
    case "cuisines":
      return <Globe2 className="size-5 shrink-0 text-brand-deep" aria-hidden />;
    case "kitchen":
      return <ChefHat className="size-5 shrink-0 text-brand-deep" aria-hidden />;
    case "community":
      return <Users className="size-5 shrink-0 text-brand-deep" aria-hidden />;
    default:
      return <ByteIcon name={NAV_ICONS[key]} className="size-5 shrink-0 text-brand-deep" />;
  }
}

/**
 * Responsive BYTE navigation drawer — 1:1 mirror of the desktop category rail
 * and dropdown panels so mobile visitors have the exact same destinations.
 */
export const MobileDrawer = memo(function MobileDrawer({
  open,
  onClose,
  currentPath,
  account,
  discovery,
  occasionSpotlight,
}: MobileDrawerProps) {
  const content = useContent();
  const { getVerticals, getRandomVariation } = content;
  const dbTags = useMemo(
    () => (typeof content.getTags === "function" ? content.getTags() : []),
    [content],
  );
  const { t, isFa, toggle } = useLanguage();
  const router = useRouter();
  const ui = UI.header as Record<string, string>;
  const searchUi = UI.search as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const clubUi = UI.club as Record<string, string>;
  const { count: favCount } = useFavorites();
  const verticals = getVerticals();
  const [query, setQuery] = useState("");

  const videosActive = currentPath === "/videos" || currentPath.startsWith("/videos/");
  const clubActive = isNavActive("club", currentPath);
  const communityActive =
    currentPath === "/about" ||
    currentPath.startsWith("/about/") ||
    currentPath === "/contact" ||
    currentPath.startsWith("/contact/") ||
    currentPath === "/partners" ||
    currentPath.startsWith("/partners/") ||
    currentPath === "/playlists" ||
    currentPath.startsWith("/playlists/");

  const desktopGroups = useMemo<DrawerMenuGroup[]>(() => {
    const recipesItems = getHeaderSubmenuItems("recipes", isFa, verticals).filter(
      (item) => !item.key.startsWith("all-"),
    );
    const articlesItems = getHeaderSubmenuItems("articles", isFa, verticals).filter(
      (item) => !item.key.startsWith("all-"),
    );
    const productsItems = getHeaderSubmenuItems("products", isFa, verticals).filter(
      (item) => !item.key.startsWith("all-"),
    );

    return [
      {
        key: "recipes",
        label: t(ui, "recipes"),
        active: isNavActive("recipes", currentPath),
        items: recipesItems,
        footerCta: {
          href: "/recipes",
          label: isFa ? "مشاهده همهٔ دستورها" : "View all recipes",
        },
      },
      {
        key: "ingredients",
        label: isFa ? "مواد اولیه" : "Ingredients",
        active: currentPath.startsWith("/ingredients") || currentPath.startsWith("/tags"),
        items: getIngredientMenuItems(isFa),
        footerCta: {
          href: "/ingredients",
          label: isFa ? "مشاهده همهٔ مواد اولیه" : "View all ingredients",
        },
      },
      {
        key: "occasions",
        label: isFa ? "مناسبت‌ها" : "Occasions",
        active: false,
        items: getOccasionMenuItems(isFa, {
          configuredSlugs: discovery?.menuOccasionSlugs,
          dbTags,
          spotlightSlug: occasionSpotlight?.enabled ? occasionSpotlight.tagSlug : undefined,
        }),
        footerCta: {
          href: "/recipes?tagGroup=occasion",
          label: isFa ? "مشاهده همهٔ مناسبت‌ها" : "View all occasions",
        },
      },
      {
        key: "cuisines",
        label: isFa ? "ملل" : "Cuisines",
        active: false,
        items: getCuisineMenuItems(isFa, {
          configuredSlugs: discovery?.menuCuisineSlugs,
          dbTags,
        }),
        footerCta: {
          href: "/recipes?tagGroup=heritage",
          label: isFa ? "مشاهده همهٔ غذاهای ملل" : "View all cuisines",
        },
      },
      {
        key: "kitchen",
        label: isFa ? "در آشپزخانه" : "In the Kitchen",
        active: isNavActive("tools", currentPath),
        items: getKitchenMenuItems(isFa),
        footerCta: {
          href: "/tools",
          label: isFa
            ? `مشاهده همهٔ ابزارها (${toPersianDigits(String(CALCULATORS.length))})`
            : `View all tools (${CALCULATORS.length})`,
        },
      },
      {
        key: "articles",
        label: t(ui, "articles"),
        active: isNavActive("articles", currentPath),
        items: articlesItems,
        footerCta: {
          href: "/log",
          label: isFa ? "مشاهده همهٔ مقاله‌ها" : "View all articles",
        },
      },
      {
        key: "products",
        label: t(ui, "products"),
        active: isNavActive("products", currentPath),
        items: productsItems,
        footerCta: {
          href: "/shop",
          label: isFa ? "مشاهده همهٔ محصولات" : "View all products",
        },
      },
      {
        key: "community",
        label: isFa ? "جامعه و ما" : "Community",
        active: communityActive,
        items: getCommunityMenuItems(isFa),
        footerCta: {
          href: "/partners",
          label: isFa ? "مشاهده همهٔ همکاران و جامعه" : "View all partners",
        },
      },
    ];
  }, [
    communityActive,
    currentPath,
    dbTags,
    discovery?.menuCuisineSlugs,
    discovery?.menuOccasionSlugs,
    isFa,
    occasionSpotlight?.enabled,
    occasionSpotlight?.tagSlug,
    t,
    ui,
    verticals,
  ]);

  const firstFiveGroups = desktopGroups.slice(0, 5);
  const lastThreeGroups = desktopGroups.slice(5);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
    setQuery("");
    onClose();
  }

  function handleRandomRecipe() {
    const pick = getRandomVariation();
    if (pick) {
      router.push(`/recipes/${pick.recipeSlug}/${pick.variationSlug}`);
    } else {
      router.push("/recipes");
    }
    onClose();
  }

  const admin = showAdminLink(account) ? account : null;
  const adminIsCreatorOnly = !!admin?.isCreator && !["admin", "editor", "staff"].includes(admin.role);

  function renderGroupAccordion(item: DrawerMenuGroup) {
    const showLineIcon = item.key === "recipes" || item.key === "articles" || item.key === "products";
    return (
      <AccordionItem key={item.key} value={item.key} className="border-0 pt-0">
        <AccordionTrigger
          className={cn(
            "min-h-11 rounded-base px-2 py-2.5 text-sm font-bold hover:bg-surface-dim data-[state=open]:border-b-0",
            item.active && "bg-mustard shadow-none text-ink-on-accent hover:bg-mustard",
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-3">
            {showLineIcon ? (
              <ByteIcon name={NAV_ICONS[item.key]} className="h-5 w-5 shrink-0 text-brand-deep" />
            ) : (
              renderGroupIcon(item.key)
            )}
            <span className="truncate">{item.label}</span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="px-1 pt-1 pb-3">
          <div dir={isFa ? "rtl" : "ltr"} className="grid grid-cols-2 gap-1">
            {item.items.map((entry) => {
              const ToolIcon = entry.calculatorIcon ? CALCULATOR_ICONS[entry.calculatorIcon] : null;
              const isCurrent = currentPath === entry.href;
              const content = (
                <>
                  {entry.verticalColor ? (
                    <span
                      aria-hidden
                      data-vertical={entry.verticalColor}
                      className="size-2.5 shrink-0 rounded-full border border-border bg-[var(--vertical-primary)]"
                    />
                  ) : ToolIcon ? (
                    <ToolIcon aria-hidden className={cn("size-4 shrink-0", !isCurrent && "text-brand-deep")} />
                  ) : entry.icon ? (
                    <ByteIcon name={SUBMENU_ICONS[entry.icon]} className={cn("size-4 shrink-0", !isCurrent && "text-brand-deep")} />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate text-start">{entry.label}</span>
                  {entry.status && (
                    <Badge variant="outline" size="xs" className="shrink-0 font-bold text-ink-soft">
                      {entry.status}
                    </Badge>
                  )}
                </>
              );

              return entry.href ? (
                <Link
                  key={entry.key}
                  href={entry.href}
                  onClick={onClose}
                  aria-current={isCurrent ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 min-w-0 items-center gap-2 rounded-base px-2.5 py-2 font-body text-xs font-semibold text-ink transition-colors sm:text-sm",
                    isCurrent
                      ? "bg-mustard text-ink-on-accent"
                      : "hover:bg-surface-dim hover:text-brand-deep",
                  )}
                >
                  {content}
                </Link>
              ) : null;
            })}

            {item.key === "recipes" && (
              <Link
                href="/playlists"
                onClick={onClose}
                aria-current={currentPath === "/playlists" ? "page" : undefined}
                className={cn(
                  "col-span-2 flex min-h-10 min-w-0 items-center gap-2 rounded-base px-2.5 py-2 font-body text-xs font-semibold text-ink transition-colors sm:text-sm",
                  currentPath === "/playlists"
                    ? "bg-mustard text-ink-on-accent"
                    : "hover:bg-surface-dim hover:text-brand-deep",
                )}
              >
                <ListVideo className={cn("size-4 shrink-0", currentPath !== "/playlists" && "text-brand-deep")} aria-hidden />
                <span>{isFa ? "مجموعه‌های منتخب" : "Curated collections"}</span>
              </Link>
            )}

            <Link
              href={item.footerCta.href}
              onClick={onClose}
              className="col-span-2 mt-1 flex min-h-9 items-center justify-between gap-2 rounded-base bg-surface-dim px-3 py-2 text-xs font-bold text-brand-deep transition-colors hover:bg-brand-deep hover:text-surface"
            >
              <span>{item.footerCta.label}</span>
              <span aria-hidden>{isFa ? "←" : "→"}</span>
            </Link>
          </div>
        </AccordionContent>
      </AccordionItem>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="end"
        dir={isFa ? "rtl" : "ltr"}
        aria-label={t(ui, "menu_open")}
        className="flex w-[min(25rem,92vw)] max-w-sm flex-col gap-0 rounded-none rounded-s-base border-2 border-ink bg-cream p-0 text-ink shadow-hard-lg"
      >
        {/* brand + account summary — aligned flush with drawer body & close key */}
        <SheetHeader className="border-b border-line bg-surface px-4 py-4 text-start sm:px-5">
          <SheetTitle className="flex min-h-11 items-center gap-2 pe-14 text-ink">
            <Link
              href="/"
              onClick={onClose}
              aria-label={isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}
              className="inline-flex items-center gap-2"
            >
              <ByteBrandLogo />
              <span className="sr-only">{isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}</span>
            </Link>
          </SheetTitle>
          {account ? (
            <SheetDescription asChild>
              <div className="mt-2.5 flex items-center gap-3 rounded-base border border-line bg-surface-dim px-3 py-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-base border border-border/60 bg-surface text-foreground">
                  <ByteIcon name="account" className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {accountDestinations(account).triggerLabel}
                  </span>
                  <span dir="ltr" className="block truncate text-xs text-ink-soft">
                    {account.email}
                  </span>
                </span>
              </div>
            </SheetDescription>
          ) : (
            <SheetDescription className="mt-1 text-xs text-ink-soft">
              {isFa ? "دستورها، ابزارها، ویدیوها و فروشگاه بایت" : "Recipes, tools, videos & stories from BYTE"}
            </SheetDescription>
          )}
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto bg-cream px-4 py-4 sm:px-5">
          {/* unified drawer search matching desktop Row 1 */}
          <form role="search" onSubmit={submitSearch}>
            <label htmlFor="mobile-site-search" className="sr-only">
              {t(searchUi, "input_aria")}
            </label>
            <div className="flex h-10 w-full items-stretch overflow-hidden rounded-base border-2 border-border bg-surface transition-colors focus-within:border-brand">
              <Input
                id="mobile-site-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                autoComplete="off"
                className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 text-sm text-ink shadow-none placeholder:text-ink-soft/70 focus-visible:ring-0"
              />
              <button
                type="submit"
                aria-label={t(searchUi, "input_aria")}
                className="inline-flex h-full min-h-0 w-11 shrink-0 cursor-pointer items-center justify-center rounded-none border-y-0 border-e-0 border-s-2 border-border bg-brand-deep text-surface shadow-none transition-colors hover:bg-brand active:bg-brand-deep/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cream"
              >
                <ByteIcon name="search" className="h-5 w-5" />
              </button>
            </div>
          </form>

          {/* 1:1 desktop menu order with airy divider hierarchy */}
          <nav aria-label={t(ui, "menu_open")} className="space-y-3">
            <div className="divide-y divide-line border-y border-line">
              <button
                type="button"
                onClick={handleRandomRecipe}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-base px-2 py-2.5 text-start font-body text-sm font-bold text-ink transition-colors hover:bg-surface-dim hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Dices className="size-5 shrink-0 text-brand-deep" aria-hidden />
                <span>{isFa ? "چی بپزم؟ (پیشنهاد شانسی)" : "Surprise Me (Random recipe)"}</span>
              </button>

              <Accordion type="single" collapsible variant="subtle" className="divide-y divide-line">
                {firstFiveGroups.map(renderGroupAccordion)}
              </Accordion>

              <Link
                href="/videos"
                onClick={onClose}
                aria-current={videosActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-base px-2 py-2.5 font-body text-sm font-bold transition-colors",
                  videosActive
                    ? "bg-mustard text-ink-on-accent"
                    : "text-ink hover:bg-surface-dim hover:text-brand-deep",
                )}
              >
                <Film className={cn("size-5 shrink-0", !videosActive && "text-brand-deep")} aria-hidden />
                <span>{t(ui, "videos") !== "videos" ? t(ui, "videos") : isFa ? "ویدیوها" : "Videos"}</span>
              </Link>

              <Accordion type="single" collapsible variant="subtle" className="divide-y divide-line">
                {lastThreeGroups.map(renderGroupAccordion)}
              </Accordion>
            </div>

            <Link
              href="/club"
              onClick={onClose}
              aria-current={clubActive ? "page" : undefined}
              className={cn(
                "pressable flex min-h-11 w-full items-center justify-between gap-3 rounded-base border-2 border-border px-3.5 py-2.5 font-body text-sm font-bold",
                clubActive
                  ? "bg-brand-deep text-surface"
                  : "bg-mustard text-ink-on-accent hover:bg-amber",
              )}
            >
              <span className="inline-flex items-center gap-3">
                <ByteIcon name="club" className="h-5 w-5" />
                <span>{isFa ? clubUi.title_fa : clubUi.title_en}</span>
              </span>
              <span aria-hidden>{isFa ? "←" : "→"}</span>
            </Link>
          </nav>

          {/* account + saved + cart */}
          <section className="space-y-2.5 border-t border-line pt-3">
            <div className="grid grid-cols-2 gap-2">
              <Button
                asChild
                variant="outline"
                className="min-h-10 justify-center gap-2 border border-border/75 bg-surface px-2 font-body text-xs font-semibold normal-case tracking-normal shadow-none hover:bg-mustard hover:text-ink-on-accent"
              >
                <Link
                  href="/favorites"
                  onClick={onClose}
                  aria-label={`${t(favs, "label")} (${favCount})`}
                >
                  <ByteIcon name="favorites" className="size-4 text-brand" />
                  <span>{t(favs, "label")}</span>
                  {favCount > 0 && (
                    <span dir="ltr" className="rounded-base border border-border/50 px-1 font-mono text-[10px]">
                      {favCount}
                    </span>
                  )}
                </Link>
              </Button>
              <CartLink
                showLabel
                className="!flex !h-10 !min-h-10 !w-full shrink-0 items-center justify-center gap-2 rounded-base !border !border-border/75 bg-surface px-2 text-foreground !shadow-none hover:bg-mustard hover:text-ink-on-accent hover:[&>svg]:text-ink-on-accent"
              />
            </div>
            {account ? (
              <div className="divide-y divide-line overflow-hidden rounded-base border border-line bg-surface">
                {accountDestinations(account)
                  .items.filter(
                    (item) =>
                      item.key !== "favorites" &&
                      item.key !== "admin_panel" &&
                      item.key !== "creator_studio",
                  )
                  .map((item) => (
                    <AccountRow
                      key={item.key}
                      item={item}
                      onAction={onClose}
                      className="min-h-11 px-3 py-2 text-ink transition-colors hover:bg-surface-dim"
                    />
                  ))}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void signOut({ redirect: false }).then(() => router.push("/"));
                  }}
                  aria-label={t(auth, "signout_aria")}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-3 py-2 text-start text-xs font-bold text-brand-deep transition-colors hover:bg-surface-dim"
                >
                  <LogOut className="size-4 shrink-0" aria-hidden />
                  <span>{isFa ? "خروج از حساب" : "Sign out"}</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={onClose}
                className="flex min-h-11 w-full items-center gap-3 rounded-base border border-border/75 bg-surface px-3 py-2 font-mono text-xs font-bold uppercase tracking-widest text-ink transition-colors hover:bg-surface-dim"
              >
                <ByteIcon name="account" className="h-5 w-5" />
                <span>{t(auth, "signin_short")}</span>
              </Link>
            )}
          </section>
        </div>

        {/* bottom rail — compact language, night mode & single admin CTA */}
        <SheetFooter className="grid w-full grid-cols-2 items-center gap-2 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className="inline-flex h-10 min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-base border border-border/75 bg-surface-dim px-2.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent"
          >
            <ByteIcon name="language" className="h-5 w-5 shrink-0" />
            <span>{isFa ? "EN" : "FA"}</span>
            <span className="font-body text-[11px] font-semibold tracking-normal">
              {isFa ? "زبان" : "LANG"}
            </span>
          </button>

          <label className="flex h-10 min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-base border border-border/75 bg-surface-dim px-2.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-cream">
            <span className="truncate">{isFa ? "حالت شب" : "Night"}</span>
            <ThemeSwitch className="!h-8 !min-h-8 !w-12 !border-2 !border-border" />
          </label>

          {admin && (
            <Button
              asChild
              variant="mustard"
              size="sm"
              className="col-span-2 h-10 min-h-10 w-full justify-center gap-2 px-3 shadow-hard-xs hover:bg-brand-deep hover:text-surface"
            >
              <Link
                href={adminHref(admin)}
                onClick={onClose}
                aria-label={
                  isFa
                    ? adminIsCreatorOnly
                      ? "استودیوی سازنده"
                      : "پنل مدیریت"
                    : adminIsCreatorOnly
                      ? "Creator studio"
                      : "Admin panel"
                }
              >
                <ByteIcon name="admin" className="h-5 w-5" />
                <span className="text-xs font-bold">
                  {isFa
                    ? adminIsCreatorOnly
                      ? "استودیوی سازنده"
                      : "پنل مدیریت"
                    : adminIsCreatorOnly
                      ? "Creator studio"
                      : "Admin panel"}
                </span>
              </Link>
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
});
