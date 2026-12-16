"use client";

/** Crisp white two-tier food editorial navigation (Allrecipes / NYT Cooking inspired). */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Dices, Heart, ListVideo } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, useContent } from "@/data/client";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { AccountMenu } from "@/components/layout/account-menu";
import { CartLink } from "@/components/layout/cart-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchSuggestions } from "@/components/search/search-suggestions";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import {
  getCommunityMenuItems,
  getCuisineMenuItems,
  getHeaderSubmenuItems,
  getIngredientMenuItems,
  getKitchenMenuItems,
  getOccasionMenuItems,
  isNavActive,
  type HeaderSubmenuItem,
  type PrimaryNavKey,
} from "@/lib/header-nav";
import type { DiscoveryConfig, OccasionSpotlightConfig } from "@/lib/site-config";
import type { AccountView } from "@/lib/account-nav";

const HEADER_NAV_TRIGGER =
  "relative inline-flex h-10 shrink-0 items-center border-b-2 border-transparent text-ink transition-colors hover:text-brand-deep focus-within:outline-none";
const HEADER_KEY =
  "pressable-sm relative inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-base border-2 border-border bg-cream px-2.5 text-ink hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const HEADER_DROPDOWN =
  "byte-dropdown-panel rounded-base border-2 border-border bg-surface p-2 font-body text-start shadow-hard-lg";

const OPEN_INTENT_MS = 120;
const CLOSE_INTENT_MS = 180;

const NAV_ITEM_ICONS: Record<NonNullable<HeaderSubmenuItem["icon"]>, ByteIconName> = {
  recipes: "recipes",
  products: "shop",
  articles: "articles",
  club: "club",
  tools: "tools",
  about: "about",
  contact: "contact",
};

function renderSubmenuItemVisual(item: HeaderSubmenuItem) {
  const ToolIcon = item.calculatorIcon ? CALCULATOR_ICONS[item.calculatorIcon] : null;
  return (
    <>
      {item.verticalColor ? (
        <span
          aria-hidden
          data-vertical={item.verticalColor}
          className="size-2.5 shrink-0 rounded-full border border-border bg-[var(--vertical-primary)]"
        />
      ) : ToolIcon ? (
        <ToolIcon aria-hidden className="size-4 shrink-0" />
      ) : item.icon ? (
        <ByteIcon name={NAV_ITEM_ICONS[item.icon]} className="size-4 shrink-0" />
      ) : null}
      <span className="min-w-0 flex-1 text-start">{item.label}</span>
      {item.status && (
        <Badge variant="outline" size="xs" className="shrink-0 font-mono text-[10px] font-bold text-ink-soft">
          {item.status}
        </Badge>
      )}
    </>
  );
}

const HeaderDropdown = memo(function HeaderDropdown({
  menuKey,
  label,
  href,
  active,
  items,
  footerCta,
  isFa,
  pathname,
  align = "start",
  isOpen,
  onToggle,
  onScheduleOpen,
  onScheduleClose,
  onCancelClose,
  onCloseImmediate,
}: {
  menuKey: string;
  label: string;
  href: string;
  active: boolean;
  items: HeaderSubmenuItem[];
  footerCta?: { href: string; label: string };
  isFa: boolean;
  pathname: string;
  align?: "start" | "end" | "center";
  isOpen: boolean;
  onToggle: (key: string) => void;
  onScheduleOpen: (key: string) => void;
  onScheduleClose: () => void;
  onCancelClose: () => void;
  onCloseImmediate: () => void;
}) {
  const triggerLinkRef = useRef<HTMLAnchorElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const dir = isFa ? "rtl" : "ltr";
  const panelId = `header-submenu-${menuKey}`;
  const isToolsMenu = menuKey === "tools" || menuKey === "kitchen";
  const isTwoColPlainMenu = !isToolsMenu && !items.some((item) => Boolean(item.verticalColor)) && items.length > 8;

  const { allItem, verticalItems, plainItems } = useMemo(() => {
    const vertical: HeaderSubmenuItem[] = [];
    const plain: HeaderSubmenuItem[] = [];
    let allEntry: HeaderSubmenuItem | undefined;
    for (const item of items) {
      if (item.key.startsWith("all-")) {
        allEntry = item;
      } else if (item.verticalColor) {
        vertical.push(item);
      } else {
        plain.push(item);
      }
    }
    return { allItem: allEntry, verticalItems: vertical, plainItems: plain };
  }, [items]);

  const isVerticalMenu = verticalItems.length > 0;
  const totalToolsLabel = isFa
    ? `همهٔ ابزارها (${toPersianDigits(String(CALCULATORS.length))})`
    : `All tools (${CALCULATORS.length})`;
  const resolvedFooter =
    footerCta ??
    (isToolsMenu
      ? { href: "/tools", label: totalToolsLabel }
      : allItem?.href
        ? { href: allItem.href, label: allItem.label }
        : undefined);
  const footerButtonNode = resolvedFooter ? (
    <div className="mt-2 border-t border-line pt-2">
      <Link
        href={resolvedFooter.href}
        onClick={onCloseImmediate}
        aria-current={pathname === resolvedFooter.href ? "page" : undefined}
        className={cn(
          "flex min-h-10 items-center justify-between gap-2 rounded-base border border-border/60 bg-surface-dim px-3 py-2 text-xs font-bold text-brand-deep transition-colors hover:border-border hover:bg-brand-deep hover:text-surface",
          pathname === resolvedFooter.href && "border-brand-deep bg-mustard text-ink-on-accent",
        )}
      >
        <span>{resolvedFooter.label}</span>
        <span aria-hidden>{isFa ? "←" : "→"}</span>
      </Link>
    </div>
  ) : null;

  const panelWidthClass = isToolsMenu
    ? "w-[min(32rem,calc(100vw-2rem))]"
    : isTwoColPlainMenu
      ? "w-[min(28rem,calc(100vw-2rem))]"
      : isVerticalMenu
        ? "w-64 max-w-[calc(100vw-2rem)]"
        : "w-52 max-w-[calc(100vw-2rem)]";

  const alignClass =
    align === "center"
      ? "start-1/2 -translate-x-1/2 rtl:translate-x-1/2"
      : align === "end"
        ? "end-0"
        : "start-0";

  return (
    <div
      dir={dir}
      className="relative"
      onPointerEnter={() => onScheduleOpen(menuKey)}
      onPointerLeave={onScheduleClose}
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          event.stopPropagation();
          onCloseImmediate();
          toggleButtonRef.current?.focus();
        }
      }}
    >
      <div
        className={cn(
          HEADER_NAV_TRIGGER,
          (active || isOpen) && "border-brand text-brand-deep font-bold",
        )}
      >
        <Link
          ref={triggerLinkRef}
          href={href}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          title={label}
          onClick={onCloseImmediate}
          className="inline-flex h-10 items-center ps-1.5 pe-0.5 font-body text-[12px] font-bold tracking-tight xl:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="whitespace-nowrap">{label}</span>
        </Link>
        <button
          ref={toggleButtonRef}
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-label={isFa ? `باز کردن زیرمنوی ${label}` : `Toggle ${label} submenu`}
          onClick={() => onToggle(menuKey)}
          className="inline-flex !min-h-0 h-8 w-5 items-center justify-center !border-0 !bg-transparent !shadow-none p-0 text-current opacity-70 transition-opacity hover:!bg-transparent hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ByteIcon
            name="down"
            className={cn("size-3.5 transition-transform duration-150", isOpen && "rotate-180")}
          />
        </button>
      </div>

      <div
        id={panelId}
        role="group"
        aria-label={isFa ? `زیرمنوی ${label}` : `${label} submenu`}
        aria-hidden={!isOpen || undefined}
        data-state={isOpen ? "open" : "closed"}
        onPointerEnter={onCancelClose}
        className={cn(
          "absolute top-full z-[60] pt-1.5 transition-opacity duration-150",
          alignClass,
          isOpen ? "pointer-events-auto visible opacity-100" : "pointer-events-none invisible opacity-0",
        )}
      >
        <div
          className={cn(
            HEADER_DROPDOWN,
            panelWidthClass,
            "transition-[transform,opacity] duration-150 ease-out motion-reduce:transform-none motion-reduce:transition-none",
            isOpen ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0",
          )}
        >
          {isToolsMenu ? (
            <div>
              <div className="grid grid-cols-2 gap-1.5">
                {items.map((item) =>
                  item.href ? (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={onCloseImmediate}
                      aria-current={pathname === item.href ? "page" : undefined}
                      className={cn(
                        "byte-dropdown-option flex min-h-10 min-w-0 items-center gap-2 rounded-base border-2 border-transparent px-2.5 py-2 text-start text-xs font-semibold text-foreground focus-visible:border-border",
                        pathname === item.href && "border-s-brand-deep bg-surface-dim font-bold text-brand-deep",
                      )}
                    >
                      {renderSubmenuItemVisual(item)}
                    </Link>
                  ) : null,
                )}
              </div>
              {footerButtonNode}
            </div>
          ) : isVerticalMenu ? (
            <div>
              <div className="space-y-0.5">
                {verticalItems.map((item) =>
                  item.href ? (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={onCloseImmediate}
                      className="byte-dropdown-option flex min-h-10 items-center gap-2.5 rounded-base border-2 border-transparent px-3 py-2 text-start text-sm font-medium text-foreground focus-visible:border-border"
                    >
                      {renderSubmenuItemVisual(item)}
                    </Link>
                  ) : null,
                )}
                {menuKey === "recipes" && (
                  <Link
                    href="/playlists"
                    onClick={onCloseImmediate}
                    aria-current={pathname === "/playlists" ? "page" : undefined}
                    className={cn(
                      "byte-dropdown-option group flex min-h-10 items-center gap-2.5 rounded-base border-2 border-transparent px-3 py-2 text-start text-sm font-semibold text-foreground focus-visible:border-border",
                      pathname === "/playlists" && "border-s-brand-deep bg-surface-dim font-bold text-brand-deep",
                    )}
                  >
                    <ListVideo className="size-4 shrink-0 text-brand-deep group-hover:text-current group-focus-visible:text-current" aria-hidden />
                    <span>{isFa ? "مجموعه‌های منتخب" : "Curated collections"}</span>
                  </Link>
                )}
              </div>
              {footerButtonNode}
            </div>
          ) : (
            <div>
              <div
                className={cn(
                  isTwoColPlainMenu
                    ? "grid max-h-[65vh] grid-cols-2 gap-1 overflow-y-auto pe-0.5"
                    : "space-y-0.5",
                )}
              >
                {plainItems.map((item) =>
                  item.href ? (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={onCloseImmediate}
                      aria-current={pathname === item.href ? "page" : undefined}
                      className={cn(
                        "byte-dropdown-option flex min-h-10 min-w-0 items-center gap-2 rounded-base border-2 border-transparent px-3 py-2 text-start font-semibold text-foreground focus-visible:border-border",
                        isTwoColPlainMenu ? "text-xs" : "text-sm",
                        pathname === item.href && "border-s-brand-deep bg-surface-dim font-bold text-brand-deep",
                      )}
                    >
                      {renderSubmenuItemVisual(item)}
                    </Link>
                  ) : null,
                )}
              </div>
              {footerButtonNode}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export function Header({
  discovery,
  occasionSpotlight,
}: {
  discovery?: DiscoveryConfig;
  occasionSpotlight?: OccasionSpotlightConfig;
} = {}) {
  const { t, isFa, toggle } = useLanguage();
  const content = useContent();
  const { getVerticals, getRandomVariation } = content;
  const dbTags = useMemo(
    () => (typeof content.getTags === "function" ? content.getTags() : []),
    [content],
  );
  const { count: favCount } = useFavorites();
  const verticals = getVerticals();
  const ui = UI.header as Record<string, string>;
  const clubUi = UI.club as Record<string, string>;
  const searchUi = UI.search as Record<string, string>;
  const favUi = UI.favorites as Record<string, string>;
  const pathname = usePathname();
  const router = useRouter();
  const { status, data: session } = useSession();
  const [resolvedAccount, setResolvedAccount] = useState<{
    sessionId: string;
    account: AccountView;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchFocused, setMobileSearchFocused] = useState(false);
  const [scrollHidden, setScrollHidden] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [previousPathname, setPreviousPathname] = useState(pathname);

  const navRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const desktopSearchBoxRef = useRef<HTMLDivElement>(null);
  const mobileSearchBoxRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const lastScrollYRef = useRef(0);

  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    setSearchFocused(false);
    setMobileSearchFocused(false);
    setScrollHidden(false);
    setSearchQuery("");
    setOpenMenuKey(null);
  }

  const mobileHidden = scrollHidden && !drawerOpen && !searchFocused && !mobileSearchFocused && !openMenuKey;

  const cancelMenuTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => cancelMenuTimers, [cancelMenuTimers]);

  useEffect(() => {
    const sessionId = session?.user?.id;
    if (status !== "authenticated" || !sessionId) return;
    const controller = new AbortController();
    void fetch("/api/me/navigation", { cache: "no-store", signal: controller.signal })
      .then(async (response) => (response.ok ? (response.json() as Promise<AccountView>) : null))
      .then((value) => {
        if (!controller.signal.aborted) setResolvedAccount(value ? { sessionId, account: value } : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResolvedAccount(null);
      });
    return () => {
      controller.abort();
    };
  }, [status, session?.user?.id]);

  const sessionId = session?.user?.id;
  const effective =
    status === "authenticated" && resolvedAccount && sessionId === resolvedAccount.sessionId
      ? resolvedAccount.account
      : null;

  const navLabel: Record<PrimaryNavKey, string> = {
    recipes: t(ui, "recipes"),
    products: t(ui, "products"),
    articles: t(ui, "articles"),
    club: isFa ? clubUi.title_fa : clubUi.title_en,
    tools: t(ui, "tools"),
  };

  const submenuByKey = useMemo(
    () => ({
      recipes: getHeaderSubmenuItems("recipes", isFa, verticals),
      ingredients: getIngredientMenuItems(isFa),
      occasions: getOccasionMenuItems(isFa, {
        configuredSlugs: discovery?.menuOccasionSlugs,
        dbTags,
        spotlightSlug: occasionSpotlight?.enabled ? occasionSpotlight.tagSlug : undefined,
      }),
      cuisines: getCuisineMenuItems(isFa, {
        configuredSlugs: discovery?.menuCuisineSlugs,
        dbTags,
      }),
      kitchen: getKitchenMenuItems(isFa),
      articles: getHeaderSubmenuItems("articles", isFa, verticals),
      products: getHeaderSubmenuItems("products", isFa, verticals),
      community: getCommunityMenuItems(isFa),
    }),
    [dbTags, discovery?.menuCuisineSlugs, discovery?.menuOccasionSlugs, isFa, occasionSpotlight?.enabled, occasionSpotlight?.tagSlug, verticals],
  );

  const closeMenuImmediate = useCallback(() => {
    cancelMenuTimers();
    setOpenMenuKey(null);
  }, [cancelMenuTimers]);

  const toggleMenu = useCallback(
    (key: string) => {
      cancelMenuTimers();
      setSearchFocused(false);
      setOpenMenuKey((prev) => (prev === key ? null : key));
    },
    [cancelMenuTimers],
  );

  const scheduleOpenMenu = useCallback(
    (key: string) => {
      cancelMenuTimers();
      openTimerRef.current = window.setTimeout(() => {
        setSearchFocused(false);
        setOpenMenuKey(key);
      }, OPEN_INTENT_MS);
    },
    [cancelMenuTimers],
  );

  const scheduleCloseMenu = useCallback(() => {
    cancelMenuTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenMenuKey(null);
    }, CLOSE_INTENT_MS);
  }, [cancelMenuTimers]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const focusSearch = useCallback(() => {
    cancelMenuTimers();
    setOpenMenuKey(null);
    setDrawerOpen(false);
    setSearchFocused(true);
    searchRef.current?.focus();
  }, [cancelMenuTimers]);

  useEffect(() => {
    if (!openMenuKey) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && navRef.current?.contains(target)) return;
      cancelMenuTimers();
      setOpenMenuKey(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [openMenuKey, cancelMenuTimers]);

  useEffect(() => {
    if (!searchFocused && !mobileSearchFocused) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (desktopSearchBoxRef.current?.contains(target) || mobileSearchBoxRef.current?.contains(target))
      ) {
        return;
      }
      setSearchFocused(false);
      setMobileSearchFocused(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [searchFocused, mobileSearchFocused]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        focusSearch();
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        focusSearch();
      } else if (event.key === "Escape") {
        if (searchFocused) setSearchFocused(false);
        if (openMenuKey) closeMenuImmediate();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchFocused, openMenuKey, focusSearch, closeMenuImmediate]);

  useEffect(() => {
    if (drawerOpen || searchFocused || mobileSearchFocused || Boolean(openMenuKey)) {
      return;
    }

    lastScrollYRef.current = Math.max(0, window.scrollY);
    let rafId: number | null = null;

    const updateOnScroll = () => {
      rafId = null;
      if (!window.matchMedia("(max-width: 1023px)").matches) {
        setScrollHidden(false);
        return;
      }
      const y = Math.max(0, window.scrollY);
      const delta = y - lastScrollYRef.current;
      if (y <= 48) {
        setScrollHidden(false);
        lastScrollYRef.current = y;
      } else if (delta > 8 && y > 72) {
        setScrollHidden(true);
        lastScrollYRef.current = y;
      } else if (delta < -6) {
        setScrollHidden(false);
        lastScrollYRef.current = y;
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateOnScroll);
    };

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [drawerOpen, searchFocused, mobileSearchFocused, openMenuKey]);

  useEffect(() => {
    document.documentElement.dataset.mobileHeaderHidden = mobileHidden ? "true" : "false";
    return () => {
      delete document.documentElement.dataset.mobileHeaderHidden;
    };
  }, [mobileHidden]);

  function handleRandomRecipe() {
    closeMenuImmediate();
    setSearchFocused(false);
    setMobileSearchFocused(false);
    const pick = getRandomVariation();
    if (pick) {
      router.push(`/recipes/${pick.recipeSlug}/${pick.variationSlug}`);
    } else {
      router.push("/recipes");
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    setSearchFocused(false);
    setMobileSearchFocused(false);
  }

  const clubActive = isNavActive("club", pathname);
  const videosActive = pathname === "/videos" || pathname.startsWith("/videos/");
  const communityActive =
    pathname === "/about" ||
    pathname.startsWith("/about/") ||
    pathname === "/contact" ||
    pathname.startsWith("/contact/") ||
    pathname === "/partners" ||
    pathname.startsWith("/partners/") ||
    pathname === "/playlists" ||
    pathname.startsWith("/playlists/");
  const ingredientsActive = pathname.startsWith("/ingredients") || pathname.startsWith("/tags");
  const videosLabel = t(ui, "videos") !== "videos" ? t(ui, "videos") : isFa ? "ویدیوها" : "Videos";
  const mobileCategoryLinks = [
    { key: "recipes", href: "/recipes", label: navLabel.recipes, active: isNavActive("recipes", pathname) },
    { key: "ingredients", href: "/ingredients", label: isFa ? "مواد اولیه" : "Ingredients", active: ingredientsActive },
    { key: "occasions", href: "/recipes?tagGroup=occasion", label: isFa ? "مناسبت‌ها" : "Occasions", active: false },
    { key: "cuisines", href: "/recipes?tagGroup=heritage", label: isFa ? "ملل" : "Cuisines", active: false },
    { key: "kitchen", href: "/tools", label: isFa ? "در آشپزخانه" : "In the Kitchen", active: isNavActive("tools", pathname) },
    { key: "videos", href: "/videos", label: videosLabel, active: videosActive },
    { key: "articles", href: "/log", label: navLabel.articles, active: isNavActive("articles", pathname) },
    { key: "products", href: "/shop", label: navLabel.products, active: isNavActive("products", pathname) },
    { key: "community", href: "/partners", label: isFa ? "جامعه و ما" : "Community", active: communityActive },
  ] as const;

  const favLabel = favUi.label ?? (isFa ? favUi.label_fa : favUi.label_en) ?? (isFa ? "علاقه‌مندی‌ها" : "Saved");
  const favBadgeText = isFa ? toPersianDigits(String(favCount)) : String(favCount);

  return (
    <>
      <header
        data-mobile-hidden={mobileHidden ? "true" : "false"}
        className={cn(
          "sticky top-0 z-50 border-b-2 border-border bg-surface text-ink shadow-hard-sm transition-transform duration-200 ease-out will-change-transform motion-reduce:transition-none",
          mobileHidden && "max-lg:-translate-y-full max-lg:pointer-events-none",
        )}
      >
        {/* Row 1: Brand · Always-visible prominent Search Bar · Saved / Cart / Account / Theme & Lang */}
        <div className="mx-auto flex h-14 w-full min-w-0 max-w-6xl items-center gap-2.5 px-3 sm:gap-4 sm:px-6 md:h-16 2xl:max-w-[1280px]">
          <Link
            href="/"
            aria-label={isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}
            className="byte-logo-trigger flex h-11 min-w-0 shrink-0 items-center gap-2 px-0.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:h-12"
          >
            <ByteBrandLogo animated className="text-xl sm:text-2xl xl:text-[26px]" />
            <span className="sr-only">{isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}</span>
          </Link>

          {/* Desktop/Tablet Always-Visible Search Bar (Allrecipes-inspired centerpiece) */}
          <div ref={desktopSearchBoxRef} className="relative hidden min-w-0 flex-1 max-w-lg md:block">
            <form
              id="header-search"
              onSubmit={submitSearch}
              role="search"
              dir={isFa ? "rtl" : "ltr"}
              className="flex h-10 w-full items-stretch overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-sm transition-colors focus-within:border-brand"
            >
              <Input
                ref={searchRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setSearchFocused(true);
                }}
                placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                aria-label={t(searchUi, "input_aria")}
                className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-3.5 text-sm text-ink shadow-none placeholder:text-ink-soft/75 focus-visible:ring-0"
              />
              <button
                type="submit"
                aria-label={t(ui, "search")}
                title={t(ui, "search")}
                className="inline-flex h-full min-h-0 w-11 shrink-0 cursor-pointer items-center justify-center rounded-none border-y-0 border-e-0 border-s-2 border-border bg-brand-deep text-surface shadow-none transition-colors hover:bg-brand active:bg-brand-deep/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cream"
              >
                <ByteIcon name="search" className="size-4" />
              </button>
            </form>
            {searchFocused && searchQuery.trim().length >= 2 && (
              <div className="absolute inset-x-0 top-full z-[60]">
                <SearchSuggestions
                  query={searchQuery}
                  isFa={isFa}
                  onSelect={() => setSearchFocused(false)}
                />
              </div>
            )}
          </div>

          {/* Action Rail */}
          <div className="ms-auto min-w-0 shrink-0">
            <div dir={isFa ? "rtl" : "ltr"} className="flex items-center gap-2">
              <Link
                href="/favorites"
                aria-label={favCount > 0 ? `${favLabel} (${favCount})` : favLabel}
                title={favLabel}
                className={cn(
                  "pressable-sm hidden h-10 items-center gap-1.5 rounded-base border-2 border-border bg-cream px-2.5 font-body text-xs font-bold text-ink hover:bg-surface-dim hover:text-brand-deep lg:inline-flex",
                  pathname === "/favorites" && "bg-mustard text-ink-on-accent hover:text-ink-on-accent",
                )}
              >
                <Heart className={cn("size-4 shrink-0 text-brand-deep", favCount > 0 && "fill-brand-deep")} aria-hidden />
                <span className="whitespace-nowrap">{favLabel}</span>
                {favCount > 0 && (
                  <span className="rounded-base border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink">
                    {favBadgeText}
                  </span>
                )}
              </Link>

              <CartLink className="!h-11 !min-h-11 !w-11 border-2 border-border bg-cream text-ink shadow-hard-sm hover:bg-mustard hover:text-ink-on-accent hover:[&>svg]:text-ink-on-accent sm:!h-10 sm:!min-h-10 sm:!w-10" />

              <AccountMenu
                account={effective}
                iconOnly
                className="!h-11 !min-h-11 !w-11 border-2 border-border bg-cream px-0 text-ink shadow-hard-sm hover:bg-mustard hover:text-ink-on-accent sm:!h-10 sm:!min-h-10 sm:!w-10"
              />

              <ThemeSwitch className="max-sm:hidden sm:!h-10 sm:!min-h-10 sm:!w-11" />

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={toggle}
                aria-label={t(ui, "switch_lang")}
                title={t(ui, "switch_lang")}
                className={cn(HEADER_KEY, "max-sm:hidden sm:!h-10 sm:!min-h-10 sm:!w-10")}
              >
                <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-wider">
                  {isFa ? "EN" : "FA"}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setDrawerOpen(true)}
                aria-label={t(ui, "menu_open")}
                title={t(ui, "menu_open")}
                aria-expanded={drawerOpen}
                className={cn(HEADER_KEY, "!h-11 !min-h-11 !w-11 !px-0 sm:!h-10 sm:!min-h-10 sm:!w-auto sm:!px-3 lg:hidden")}
              >
                <ByteIcon name="menu" className="h-5 w-5" />
                <span className="hidden text-[11px] font-semibold sm:inline">
                  {isFa ? ui.menu_fa : ui.menu_en}
                </span>
              </Button>
            </div>
          </div>
        </div>

        {/* Row 2 (Desktop lg+): Complete Horizontal Category Rail */}
        <nav
          ref={navRef}
          aria-label={t(ui, "menu_open")}
          className="hidden border-t border-line/80 bg-surface lg:block"
        >
          <div className="mx-auto flex h-11 w-full max-w-6xl items-center justify-between gap-2 px-6 2xl:max-w-[1280px]">
            <div className="flex min-w-0 items-center gap-1.5 xl:gap-3">
              <button
                type="button"
                onClick={handleRandomRecipe}
                aria-label={isFa ? "پیشنهاد شانسی: نمایش یک دستور تصادفی" : "Surprise me with a random recipe"}
                title={isFa ? "پیشنهاد شانسی: نمایش یک دستور تصادفی" : "Random recipe"}
                className="group inline-flex !min-h-0 h-10 shrink-0 cursor-pointer items-center gap-1.5 !rounded-none !border-0 border-b-2 border-transparent !bg-transparent px-1.5 font-body text-[12px] font-bold text-ink !shadow-none transition-colors hover:!bg-transparent hover:text-brand-deep xl:text-[13px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Dices
                  className="size-4 shrink-0 text-brand-deep transition-transform duration-300 group-hover:rotate-180 motion-reduce:transform-none"
                  aria-hidden
                />
                <span>{isFa ? "چی بپزم؟" : "Surprise Me"}</span>
              </button>

              <HeaderDropdown
                menuKey="recipes"
                label={navLabel.recipes}
                href="/recipes"
                active={isNavActive("recipes", pathname)}
                items={submenuByKey.recipes}
                footerCta={{
                  href: "/recipes",
                  label: isFa ? "مشاهده همهٔ دستورها" : "View all recipes",
                }}
                isFa={isFa}
                pathname={pathname}
                align="start"
                isOpen={openMenuKey === "recipes"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <HeaderDropdown
                menuKey="ingredients"
                label={isFa ? "مواد اولیه" : "Ingredients"}
                href="/ingredients"
                active={ingredientsActive}
                items={submenuByKey.ingredients}
                footerCta={{
                  href: "/ingredients",
                  label: isFa ? "مشاهده همهٔ مواد اولیه" : "View all ingredients",
                }}
                isFa={isFa}
                pathname={pathname}
                align="start"
                isOpen={openMenuKey === "ingredients"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <HeaderDropdown
                menuKey="occasions"
                label={isFa ? "مناسبت‌ها" : "Occasions"}
                href="/recipes?tagGroup=occasion"
                active={false}
                items={submenuByKey.occasions}
                footerCta={{
                  href: "/recipes?tagGroup=occasion",
                  label: isFa ? "مشاهده همهٔ مناسبت‌ها" : "View all occasions",
                }}
                isFa={isFa}
                pathname={pathname}
                align="start"
                isOpen={openMenuKey === "occasions"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <HeaderDropdown
                menuKey="cuisines"
                label={isFa ? "ملل" : "Cuisines"}
                href="/recipes?tagGroup=heritage"
                active={false}
                items={submenuByKey.cuisines}
                footerCta={{
                  href: "/recipes?tagGroup=heritage",
                  label: isFa ? "مشاهده همهٔ غذاهای ملل" : "View all cuisines",
                }}
                isFa={isFa}
                pathname={pathname}
                align="start"
                isOpen={openMenuKey === "cuisines"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <HeaderDropdown
                menuKey="kitchen"
                label={isFa ? "در آشپزخانه" : "In the Kitchen"}
                href="/tools"
                active={isNavActive("tools", pathname)}
                items={submenuByKey.kitchen}
                footerCta={{
                  href: "/tools",
                  label: isFa
                    ? `مشاهده همهٔ ابزارها (${toPersianDigits(String(CALCULATORS.length))})`
                    : `View all tools (${CALCULATORS.length})`,
                }}
                isFa={isFa}
                pathname={pathname}
                align="center"
                isOpen={openMenuKey === "kitchen"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <Link
                href="/videos"
                onClick={closeMenuImmediate}
                aria-current={videosActive ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center border-b-2 border-transparent px-1.5 font-body text-[12px] font-bold text-ink transition-colors hover:text-brand-deep xl:text-[13px] whitespace-nowrap",
                  videosActive && "border-brand text-brand-deep",
                )}
              >
                {t(ui, "videos") !== "videos" ? t(ui, "videos") : isFa ? "ویدیوها" : "Videos"}
              </Link>

              <HeaderDropdown
                menuKey="articles"
                label={navLabel.articles}
                href="/log"
                active={isNavActive("articles", pathname)}
                items={submenuByKey.articles}
                footerCta={{
                  href: "/log",
                  label: isFa ? "مشاهده همهٔ مقاله‌ها" : "View all articles",
                }}
                isFa={isFa}
                pathname={pathname}
                align="end"
                isOpen={openMenuKey === "articles"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <HeaderDropdown
                menuKey="products"
                label={navLabel.products}
                href="/shop"
                active={isNavActive("products", pathname)}
                items={submenuByKey.products}
                footerCta={{
                  href: "/shop",
                  label: isFa ? "مشاهده همهٔ محصولات" : "View all products",
                }}
                isFa={isFa}
                pathname={pathname}
                align="end"
                isOpen={openMenuKey === "products"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />

              <HeaderDropdown
                menuKey="community"
                label={isFa ? "جامعه و ما" : "Community"}
                href="/partners"
                active={communityActive}
                items={submenuByKey.community}
                footerCta={{
                  href: "/partners",
                  label: isFa ? "مشاهده همهٔ همکاران و جامعه" : "View all partners",
                }}
                isFa={isFa}
                pathname={pathname}
                align="end"
                isOpen={openMenuKey === "community"}
                onToggle={toggleMenu}
                onScheduleOpen={scheduleOpenMenu}
                onScheduleClose={scheduleCloseMenu}
                onCancelClose={cancelMenuTimers}
                onCloseImmediate={closeMenuImmediate}
              />
            </div>

            <Link
              href="/club"
              aria-label={navLabel.club}
              aria-current={clubActive ? "page" : undefined}
              onClick={closeMenuImmediate}
              className={cn(
                "pressable-sm inline-flex h-8 shrink-0 items-center rounded-base border-2 border-border px-3 font-body text-xs font-bold whitespace-nowrap",
                clubActive
                  ? "bg-brand-deep text-surface"
                  : "bg-mustard text-ink-on-accent hover:bg-amber",
              )}
            >
              {navLabel.club}
            </Link>
          </div>
        </nav>

        {/* Row 2 (Mobile & Tablet <lg): Unified Search (below md) + Exact Desktop Category Rail */}
        <div className="border-t border-line/80 bg-surface lg:hidden">
          <div ref={mobileSearchBoxRef} className="relative px-3 pt-1 pb-0.5 md:hidden">
            <form
              onSubmit={submitSearch}
              role="search"
              dir={isFa ? "rtl" : "ltr"}
              className="flex h-9 w-full items-stretch overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-sm transition-colors focus-within:border-brand"
            >
              <Input
                type="search"
                value={searchQuery}
                onFocus={() => setMobileSearchFocused(true)}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setMobileSearchFocused(true);
                }}
                placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                aria-label={t(searchUi, "input_aria")}
                className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-3 text-sm text-ink shadow-none placeholder:text-ink-soft/75 focus-visible:ring-0"
              />
              <button
                type="submit"
                aria-label={t(ui, "search")}
                title={t(ui, "search")}
                className="inline-flex h-full min-h-0 w-11 shrink-0 cursor-pointer items-center justify-center rounded-none border-y-0 border-e-0 border-s-2 border-border bg-brand-deep text-surface shadow-none transition-colors hover:bg-brand active:bg-brand-deep/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cream"
              >
                <ByteIcon name="search" className="size-4" />
              </button>
            </form>
            {mobileSearchFocused && searchQuery.trim().length >= 2 && (
              <div className="absolute inset-x-3 top-full z-[70]">
                <SearchSuggestions
                  query={searchQuery}
                  isFa={isFa}
                  onSelect={() => setMobileSearchFocused(false)}
                  className="!mt-1.5"
                />
              </div>
            )}
          </div>

          <div className="relative">
            <nav
              aria-label={t(ui, "menu_open")}
              dir={isFa ? "rtl" : "ltr"}
              className="no-scrollbar flex h-10 w-full min-w-0 max-w-full items-center gap-2 overflow-x-auto px-3 pe-9 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6 sm:pe-10"
            >
              <button
                type="button"
                onClick={handleRandomRecipe}
                aria-label={isFa ? "پیشنهاد شانسی: نمایش یک دستور تصادفی" : "Random recipe"}
                className="group inline-flex !min-h-0 h-10 shrink-0 cursor-pointer items-center gap-1.5 !rounded-none !border-0 border-b-2 border-transparent !bg-transparent px-1.5 font-body text-xs font-bold text-ink !shadow-none whitespace-nowrap transition-colors hover:!bg-transparent hover:text-brand-deep"
              >
                <Dices className="size-3.5 shrink-0 text-brand-deep" aria-hidden />
                <span>{isFa ? "چی بپزم؟" : "Surprise Me"}</span>
              </button>

              {mobileCategoryLinks.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-10 min-w-9 shrink-0 items-center justify-center border-b-2 px-2 font-body text-xs font-bold whitespace-nowrap transition-colors",
                    item.active
                      ? "border-brand text-brand-deep"
                      : "border-transparent text-ink hover:text-brand-deep",
                  )}
                >
                  {item.label}
                </Link>
              ))}

              <Link
                href="/club"
                aria-label={navLabel.club}
                aria-current={clubActive ? "page" : undefined}
                className={cn(
                  "pressable-sm ms-1 inline-flex h-8 min-h-8 shrink-0 items-center rounded-base border-2 border-border px-3 font-body text-xs font-bold whitespace-nowrap",
                  clubActive
                    ? "bg-brand-deep text-surface"
                    : "bg-mustard text-ink-on-accent hover:bg-amber",
                )}
              >
                {navLabel.club}
              </Link>
            </nav>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 end-0 w-9 bg-gradient-to-l from-surface via-surface/80 to-transparent rtl:bg-gradient-to-r"
            />
          </div>
        </div>
      </header>

      <MobileDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        currentPath={pathname}
        account={effective}
        discovery={discovery}
        occasionSpotlight={occasionSpotlight}
      />
    </>
  );
}
