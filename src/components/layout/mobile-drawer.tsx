"use client";

import { memo, useMemo, useState } from "react";
import Link from "next/link";
import { ChefHat, Compass, Dices, Film, Globe2, ListVideo, Users } from "lucide-react";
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
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  account?: AccountView | null;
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
}: MobileDrawerProps) {
  const { getVerticals, getRandomVariation } = useContent();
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
        items: getOccasionMenuItems(isFa),
        footerCta: {
          href: "/recipes?tagGroup=occasion",
          label: isFa ? "مشاهده همهٔ مناسبت‌ها" : "View all occasions",
        },
      },
      {
        key: "cuisines",
        label: isFa ? "ملل" : "Cuisines",
        active: false,
        items: getCuisineMenuItems(isFa),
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
  }, [communityActive, currentPath, isFa, t, ui, verticals]);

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
      <AccordionItem key={item.key} value={item.key}>
        <AccordionTrigger
          className={cn(
            "min-h-12 px-3 py-2 text-sm font-bold",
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
        <AccordionContent className="p-2.5">
          <div dir={isFa ? "rtl" : "ltr"} className="flex flex-wrap items-start gap-1.5">
            {item.items.map((entry) => {
              const ToolIcon = entry.calculatorIcon ? CALCULATOR_ICONS[entry.calculatorIcon] : null;
              const content = (
                <>
                  {entry.verticalColor ? (
                    <span
                      aria-hidden
                      data-vertical={entry.verticalColor}
                      className="size-2.5 shrink-0 rounded-full border border-border bg-[var(--vertical-primary)]"
                    />
                  ) : ToolIcon ? (
                    <ToolIcon aria-hidden className="size-4 shrink-0" />
                  ) : entry.icon ? (
                    <ByteIcon name={SUBMENU_ICONS[entry.icon]} className="size-4 shrink-0" />
                  ) : null}
                  <span className="min-w-0 flex-1 text-start">{entry.label}</span>
                  {entry.status && (
                    <Badge variant="outline" size="xs" className="shrink-0 font-bold text-ink-soft">
                      {entry.status}
                    </Badge>
                  )}
                </>
              );

              return entry.href ? (
                <Button
                  key={entry.key}
                  asChild
                  variant={currentPath === entry.href ? "mustard" : "outline"}
                  size="sm"
                  className={cn(
                    "min-h-10 min-w-0 flex-[1_1_46%] justify-start gap-2 px-2.5 py-2 font-body text-xs font-semibold normal-case tracking-normal sm:text-sm",
                    currentPath === entry.href ? "shadow-none" : "bg-surface",
                  )}
                >
                  <Link
                    href={entry.href}
                    onClick={onClose}
                    aria-current={currentPath === entry.href ? "page" : undefined}
                  >
                    {content}
                  </Link>
                </Button>
              ) : null;
            })}

            {item.key === "recipes" && (
              <Button
                asChild
                variant={currentPath === "/playlists" ? "mustard" : "outline"}
                size="sm"
                className={cn(
                  "min-h-10 min-w-0 flex-[1_1_100%] justify-start gap-2 px-2.5 py-2 font-body text-xs font-semibold normal-case tracking-normal sm:text-sm",
                  currentPath === "/playlists" ? "shadow-none" : "bg-surface",
                )}
              >
                <Link
                  href="/playlists"
                  onClick={onClose}
                  aria-current={currentPath === "/playlists" ? "page" : undefined}
                >
                  <ListVideo className="size-4 shrink-0 text-brand-deep" aria-hidden />
                  <span>{isFa ? "مجموعه‌های منتخب" : "Curated collections"}</span>
                </Link>
              </Button>
            )}

            <Link
              href={item.footerCta.href}
              onClick={onClose}
              className="mt-1 flex min-h-10 w-full basis-full items-center justify-between gap-2 rounded-base border border-border/60 bg-surface-dim px-3 py-2 text-xs font-bold text-brand-deep transition-colors hover:border-border hover:bg-brand-deep hover:text-surface"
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
        className="flex w-[min(25rem,92vw)] max-w-sm flex-col gap-0 rounded-base border-2 border-ink bg-cream p-0 text-ink shadow-hard-lg"
      >
        {/* brand + account summary */}
        <SheetHeader className="border-b-2 border-border bg-surface p-4 text-start">
          <SheetTitle className="flex items-center gap-2 pe-12 text-ink">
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
              <div className="mt-3 flex items-center gap-3 rounded-base border-2 border-border bg-cream p-3">
                <span className="flex size-10 items-center justify-center rounded-base border-2 border-border bg-secondary-background text-foreground">
                  <ByteIcon name="account" className="h-6 w-6" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-ink">
                    {accountDestinations(account).triggerLabel}
                  </span>
                  <span dir="ltr" className="block truncate text-xs text-ink-soft">
                    {account.email}
                  </span>
                </span>
              </div>
            </SheetDescription>
          ) : (
            <SheetDescription className="mt-1 text-ink-soft">
              {isFa ? "دستورها، ابزارها، ویدیوها و فروشگاه بایت" : "Recipes, tools, videos & stories from BYTE"}
            </SheetDescription>
          )}
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto bg-cream p-4 sm:p-5">
          {/* unified drawer search matching desktop Row 1 */}
          <form role="search" onSubmit={submitSearch}>
            <label htmlFor="mobile-site-search" className="sr-only">
              {t(searchUi, "input_aria")}
            </label>
            <div className="flex h-11 w-full items-stretch overflow-hidden rounded-base border-2 border-border bg-surface shadow-hard-sm transition-colors focus-within:border-brand">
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
                className="inline-flex h-full min-h-0 w-12 shrink-0 cursor-pointer items-center justify-center rounded-none border-y-0 border-e-0 border-s-2 border-border bg-brand-deep text-surface shadow-none transition-colors hover:bg-brand active:bg-brand-deep/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cream"
              >
                <ByteIcon name="search" className="h-5 w-5" />
              </button>
            </div>
          </form>

          {/* 1:1 desktop menu order */}
          <nav aria-label={t(ui, "menu_open")} className="space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleRandomRecipe}
              className="min-h-12 w-full justify-start gap-3 bg-surface px-3 py-2 font-body text-sm font-bold normal-case tracking-normal text-ink hover:bg-mustard hover:text-ink-on-accent"
            >
              <Dices className="size-5 shrink-0 text-brand-deep" aria-hidden />
              <span>{isFa ? "چی بپزم؟ (پیشنهاد تصادفی)" : "Surprise Me (Random recipe)"}</span>
            </Button>

            <Accordion type="single" collapsible variant="surface" className="space-y-1.5">
              {firstFiveGroups.map(renderGroupAccordion)}
            </Accordion>

            <Button
              asChild
              variant={videosActive ? "mustard" : "outline"}
              className={cn(
                "min-h-12 w-full justify-start gap-3 px-3 py-2 font-body text-sm font-bold normal-case tracking-normal",
                videosActive ? "shadow-none" : "bg-surface",
              )}
            >
              <Link href="/videos" onClick={onClose} aria-current={videosActive ? "page" : undefined}>
                <Film className="size-5 shrink-0 text-brand-deep" aria-hidden />
                <span>{t(ui, "videos") !== "videos" ? t(ui, "videos") : isFa ? "ویدیوها" : "Videos"}</span>
              </Link>
            </Button>

            <Accordion type="single" collapsible variant="surface" className="space-y-1.5">
              {lastThreeGroups.map(renderGroupAccordion)}
            </Accordion>

            <Button
              asChild
              variant="mustard"
              className={cn(
                "min-h-12 w-full justify-start gap-3 px-3 py-2 font-body text-sm font-bold normal-case tracking-normal",
                clubActive && "bg-brand-deep text-surface hover:bg-brand",
              )}
            >
              <Link href="/club" onClick={onClose} aria-current={clubActive ? "page" : undefined}>
                <ByteIcon name="club" className="h-5 w-5" />
                {isFa ? clubUi.title_fa : clubUi.title_en}
              </Link>
            </Button>
          </nav>

          {/* account + saved + cart */}
          <section className="border-t-2 border-border/40 pt-4">
            <div className="mb-3 grid grid-cols-2 gap-2">
              <Button
                asChild
                variant="outline"
                className="min-h-11 justify-center gap-2 bg-surface px-2 font-body text-xs font-semibold normal-case tracking-normal hover:bg-mustard hover:text-ink-on-accent"
              >
                <Link
                  href="/favorites"
                  onClick={onClose}
                  aria-label={`${t(favs, "label")} (${favCount})`}
                >
                  <ByteIcon name="favorites" className="size-5 text-brand" />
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
                className="pressable-sm flex h-11 min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-base border-2 border-border bg-surface px-2 text-foreground hover:bg-mustard hover:text-ink-on-accent hover:[&>svg]:text-ink-on-accent"
              />
            </div>
            {account ? (
              <div className="overflow-hidden rounded-base border-2 border-border bg-surface">
                {accountDestinations(account)
                  .items.filter((item) => item.key !== "favorites")
                  .map((item) => (
                    <AccountRow
                      key={item.key}
                      item={item}
                      onAction={onClose}
                      className="min-h-12 border-b border-ink/10 px-3 py-2 text-ink last:border-0 hover:bg-mustard hover:text-ink-on-accent"
                    />
                  ))}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onClose();
                    void signOut({ redirect: false }).then(() => router.push("/"));
                  }}
                  aria-label={t(auth, "signout_aria")}
                  className="min-h-12 w-full justify-start gap-3 rounded-none border-0 border-t-2 border-border/40 px-3 py-2 text-start text-xs font-bold text-ink-soft shadow-none hover:bg-mustard hover:text-ink-on-accent"
                >
                  <ByteIcon name="account" className="h-6 w-6" />
                  {isFa ? "خروج از حساب" : "Sign out"}
                </Button>
              </div>
            ) : (
              <Button
                asChild
                variant="outline"
                className="min-h-12 w-full justify-start gap-3 bg-surface px-3 font-mono text-xs font-bold uppercase tracking-widest"
              >
                <Link href="/login" onClick={onClose}>
                  <ByteIcon name="account" className="h-6 w-6" />
                  {t(auth, "signin_short")}
                </Link>
              </Button>
            )}
          </section>
        </div>

        {/* bottom rail — language, admin and theme */}
        <SheetFooter className="grid w-full grid-cols-2 items-center gap-2 border-t-2 border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className={cn(
              "h-11 min-w-11 w-full justify-center px-3 font-mono text-[10px] font-bold uppercase tracking-widest",
              !admin && "col-span-2",
            )}
          >
            <ByteIcon name="language" className="h-6 w-6" />
            {isFa ? "EN" : "FA"}
            <span className="ms-1">{isFa ? "زبان" : "LANG"}</span>
          </Button>
          {admin && (
            <Button
              asChild
              variant="mustard"
              size="sm"
              className="h-11 min-h-11 w-full justify-center gap-2 px-3 hover:bg-brand-deep hover:text-surface"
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
                <ByteIcon name="admin" className="h-6 w-6" />
                <span className="text-xs font-semibold">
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
          <label className="col-span-2 flex w-full cursor-pointer items-center justify-between rounded-base border-2 border-border bg-surface-dim px-3 py-2 text-xs font-semibold text-ink-soft transition-colors hover:bg-cream">
            <span>{isFa ? "حالت شب" : "Night mode"}</span>
            <ThemeSwitch className="!h-9 !min-h-9 !w-12 !border-2 !border-border" />
          </label>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
});
