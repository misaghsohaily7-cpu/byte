"use client";

/** Warm BYTE navigation shared by the desktop header and compact menu. */

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ListVideo } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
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
  PRIMARY_NAV,
  getFeaturedHeaderTools,
  getHeaderSubmenuItems,
  isNavActive,
  type HeaderSubmenuItem,
  type PrimaryNavKey,
} from "@/lib/header-nav";
import type { AccountView } from "@/lib/account-nav";

const HEADER_NAV_TRIGGER =
  "relative inline-flex min-h-10 shrink-0 items-center rounded-base border-2 border-transparent text-ink transition-colors hover:bg-mustard/25 hover:text-ink focus-within:outline-none";
const HEADER_KEY =
  "relative inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-base border-2 border-border bg-secondary-background px-2 text-ink shadow-hard-sm pressable-sm transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const HEADER_DROPDOWN =
  "byte-dropdown-panel rounded-base border-2 border-border bg-cream p-2 font-body text-start shadow-hard";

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
          className="size-2.5 shrink-0 rounded-[2px] border border-border bg-[var(--vertical-primary)]"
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
  isFa: boolean;
  pathname: string;
  align?: "start" | "end";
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
  const isToolsMenu = menuKey === "tools";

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

  const panelWidthClass = isToolsMenu
    ? "w-[min(32rem,calc(100vw-2rem))]"
    : isVerticalMenu
      ? "w-64"
      : "w-52";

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
          (active || isOpen) && "border-border bg-mustard text-ink-on-accent shadow-none hover:bg-mustard hover:text-ink-on-accent",
        )}
      >
        <Link
          ref={triggerLinkRef}
          href={href}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          title={label}
          onClick={onCloseImmediate}
          className="inline-flex min-h-10 items-center ps-3 pe-1 py-1.5 font-body text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:text-[13px]"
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
          className="inline-flex !min-h-0 h-8 w-6 items-center justify-center !border-0 !bg-transparent !shadow-none p-0 text-current opacity-75 transition-opacity hover:!bg-transparent hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          "absolute top-full z-[60] pt-2 transition-opacity duration-150",
          align === "end" ? "end-0" : "start-0",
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
                        "byte-dropdown-option flex min-h-10 min-w-0 items-center gap-2 rounded-base px-2.5 py-2 text-start text-xs font-semibold text-foreground",
                        pathname === item.href && "bg-mustard text-ink-on-accent",
                      )}
                    >
                      {renderSubmenuItemVisual(item)}
                    </Link>
                  ) : null,
                )}
              </div>
              <div className="mt-2 border-t-2 border-line pt-2">
                <Link
                  href="/tools"
                  onClick={onCloseImmediate}
                  aria-current={pathname === "/tools" ? "page" : undefined}
                  className={cn(
                    "byte-dropdown-option flex min-h-10 items-center justify-between rounded-base px-3 py-2 text-xs font-bold text-ink",
                    pathname === "/tools" && "bg-mustard text-ink-on-accent",
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <ByteIcon name="tools" className="size-4 shrink-0" />
                    <span>{totalToolsLabel}</span>
                  </span>
                  <span aria-hidden>{isFa ? "←" : "→"}</span>
                </Link>
              </div>
            </div>
          ) : isVerticalMenu ? (
            <div>
              <div className="space-y-1">
                {verticalItems.map((item) =>
                  item.href ? (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={onCloseImmediate}
                      className="byte-dropdown-option flex min-h-10 items-center gap-2.5 rounded-base px-3 py-2 text-start text-sm font-medium text-foreground"
                    >
                      {renderSubmenuItemVisual(item)}
                    </Link>
                  ) : null,
                )}
              </div>
              {allItem?.href && (
                <div className="mt-1.5 space-y-1 border-t-2 border-line pt-1.5">
                  <Link
                    href={allItem.href}
                    onClick={onCloseImmediate}
                    aria-current={pathname === allItem.href ? "page" : undefined}
                    className={cn(
                      "byte-dropdown-option flex min-h-10 items-center gap-2.5 rounded-base px-3 py-2 text-start text-sm font-bold text-ink",
                      pathname === allItem.href && "bg-mustard text-ink-on-accent",
                    )}
                  >
                    {renderSubmenuItemVisual(allItem)}
                  </Link>
                  {menuKey === "recipes" && (
                    <Link
                      href="/playlists"
                      onClick={onCloseImmediate}
                      aria-current={pathname === "/playlists" ? "page" : undefined}
                      className={cn(
                        "byte-dropdown-option flex min-h-10 items-center gap-2.5 rounded-base px-3 py-2 text-start text-sm font-semibold text-foreground",
                        pathname === "/playlists" && "bg-mustard text-ink-on-accent",
                      )}
                    >
                      <ListVideo className="size-4 shrink-0 text-brand-deep" aria-hidden />
                      <span>{isFa ? "مجموعه‌های منتخب" : "Curated collections"}</span>
                    </Link>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {plainItems.map((item) =>
                item.href ? (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={onCloseImmediate}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className={cn(
                      "byte-dropdown-option flex min-h-10 items-center gap-2.5 rounded-base px-3 py-2 text-start text-sm font-semibold text-foreground",
                      pathname === item.href && "bg-mustard text-ink-on-accent",
                    )}
                  >
                    {renderSubmenuItemVisual(item)}
                  </Link>
                ) : null,
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export function Header() {
  const { t, isFa, toggle } = useLanguage();
  const { getVerticals } = useContent();
  const verticals = getVerticals();
  const ui = UI.header as Record<string, string>;
  const clubUi = UI.club as Record<string, string>;
  const searchUi = UI.search as Record<string, string>;
  const pathname = usePathname();
  const router = useRouter();
  const { status, data: session } = useSession();
  const [resolvedAccount, setResolvedAccount] = useState<{
    sessionId: string;
    account: AccountView;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [previousPathname, setPreviousPathname] = useState(pathname);

  const navRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const searchFormRef = useRef<HTMLFormElement>(null);
  const lastScrollYRef = useRef(0);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    setSearchOpen(false);
    setSearchQuery("");
    setOpenMenuKey(null);
    setHeaderHidden(false);
  }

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

  const submenuByKey = useMemo(() => {
    const entries: Record<Exclude<PrimaryNavKey, "club">, HeaderSubmenuItem[]> = {
      recipes: getHeaderSubmenuItems("recipes", isFa, verticals),
      articles: getHeaderSubmenuItems("articles", isFa, verticals),
      products: getHeaderSubmenuItems("products", isFa, verticals),
      tools: getFeaturedHeaderTools(isFa),
    };
    return entries;
  }, [isFa, verticals]);

  const aboutLabel = t(ui, "about_us");
  const contactLabel = t(ui, "contact_us");
  const usItems = useMemo<HeaderSubmenuItem[]>(
    () => [
      { key: "about", href: "/about", label: aboutLabel, icon: "about" },
      { key: "contact", href: "/contact", label: contactLabel, icon: "contact" },
    ],
    [aboutLabel, contactLabel],
  );

  const closeMenuImmediate = useCallback(() => {
    cancelMenuTimers();
    setOpenMenuKey(null);
  }, [cancelMenuTimers]);

  const toggleMenu = useCallback(
    (key: string) => {
      cancelMenuTimers();
      setSearchOpen(false);
      setOpenMenuKey((prev) => (prev === key ? null : key));
    },
    [cancelMenuTimers],
  );

  const scheduleOpenMenu = useCallback(
    (key: string) => {
      cancelMenuTimers();
      openTimerRef.current = window.setTimeout(() => {
        setSearchOpen(false);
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
  const openSearch = useCallback(() => {
    cancelMenuTimers();
    setOpenMenuKey(null);
    setDrawerOpen(false);
    setSearchOpen(true);
  }, [cancelMenuTimers]);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery("");
  }, []);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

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
    if (!searchOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (searchFormRef.current?.contains(target) || searchTriggerRef.current?.contains(target))
      ) {
        return;
      }
      setSearchOpen(false);
      setSearchQuery("");
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [searchOpen]);

  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollYRef.current;
      if (y < 64) {
        setHeaderHidden(false);
      } else if (dy > 8) {
        setHeaderHidden(true);
      } else if (dy < -8) {
        setHeaderHidden(false);
      }
      lastScrollYRef.current = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        openSearch();
      } else if (event.key === "Escape") {
        if (searchOpen) closeSearch();
        if (openMenuKey) closeMenuImmediate();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, openMenuKey, openSearch, closeSearch, closeMenuImmediate]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    closeSearch();
  }

  const clubActive = isNavActive("club", pathname);
  const usActive =
    pathname === "/about" ||
    pathname.startsWith("/about/") ||
    pathname === "/contact" ||
    pathname.startsWith("/contact/");
  const hideHeader = headerHidden && !searchOpen && !drawerOpen && !openMenuKey;

  return (
    <>
      <header
        data-header-hidden={hideHeader ? "true" : undefined}
        className={cn(
          "sticky top-0 z-50 border-b-2 border-ink bg-cream text-ink shadow-[0_3px_0_0_var(--color-ink)] transition-transform duration-200 will-change-transform motion-reduce:transition-none",
          hideHeader ? "-translate-y-full" : "translate-y-0",
        )}
      >
        <div className="mx-auto flex h-16 w-full min-w-0 max-w-6xl items-center gap-1 px-2.5 sm:gap-3 sm:px-6 2xl:max-w-[1280px]">
          {/* brand anchor */}
          <Link
            href="/"
            aria-label={isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}
            className="byte-logo-trigger flex h-14 min-w-0 shrink items-center gap-2 overflow-hidden border-2 border-transparent px-0.5 text-ink sm:px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ByteBrandLogo animated className="text-xl sm:text-2xl xl:text-3xl" />
            <span className="sr-only">{isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}</span>
          </Link>

          {/* center nav */}
          <nav
            ref={navRef}
            aria-label={t(ui, "menu_open")}
            className="mx-auto hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1.5"
          >
            {PRIMARY_NAV.map((item) => {
              const active = isNavActive(item.key, pathname);
              if (item.key === "club") {
                return (
                  <Link
                    key={item.key}
                    href={item.to}
                    aria-label={navLabel.club}
                    aria-current={clubActive ? "page" : undefined}
                    onClick={closeMenuImmediate}
                    className={cn(
                      HEADER_NAV_TRIGGER,
                      "px-3 py-1.5 font-body text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:text-[13px]",
                      clubActive && "border-border bg-mustard text-ink-on-accent shadow-none hover:bg-mustard hover:text-ink-on-accent",
                    )}
                  >
                    <span className="whitespace-nowrap">{navLabel.club}</span>
                  </Link>
                );
              }
              return (
                <HeaderDropdown
                  key={item.key}
                  menuKey={item.key}
                  label={navLabel[item.key]}
                  href={item.to}
                  active={active}
                  items={submenuByKey[item.key]}
                  isFa={isFa}
                  pathname={pathname}
                  align={item.key === "tools" ? "end" : "start"}
                  isOpen={openMenuKey === item.key}
                  onToggle={toggleMenu}
                  onScheduleOpen={scheduleOpenMenu}
                  onScheduleClose={scheduleCloseMenu}
                  onCancelClose={cancelMenuTimers}
                  onCloseImmediate={closeMenuImmediate}
                />
              );
            })}
            <HeaderDropdown
              menuKey="us"
              label={t(ui, "us")}
              href="/about"
              active={usActive}
              items={usItems}
              isFa={isFa}
              pathname={pathname}
              align="end"
              isOpen={openMenuKey === "us"}
              onToggle={toggleMenu}
              onScheduleOpen={scheduleOpenMenu}
              onScheduleClose={scheduleCloseMenu}
              onCancelClose={cancelMenuTimers}
              onCloseImmediate={closeMenuImmediate}
            />
          </nav>

          {/* action rail */}
          <div className="ms-auto min-w-0 shrink-0">
            <div dir="ltr" className="flex items-center gap-1 sm:gap-2">
              <ThemeSwitch className="!h-11 !min-h-11 !w-12 md:!h-10 md:!min-h-10" />

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={toggle}
                aria-label={t(ui, "switch_lang")}
                title={t(ui, "switch_lang")}
                className={cn(HEADER_KEY, "!h-10 !min-h-10 !w-10 !px-0 sm:!h-11 sm:!min-h-11 sm:!w-11 md:!h-10 md:!min-h-10 md:!w-11")}
              >
                <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-wider">
                  {isFa ? "EN" : "FA"}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="icon"
                ref={searchTriggerRef}
                onClick={() => (searchOpen ? closeSearch() : openSearch())}
                aria-label={t(ui, "search")}
                aria-expanded={searchOpen}
                aria-controls="header-search"
                title={t(ui, "search")}
                className={cn(HEADER_KEY, "!h-10 !min-h-10 !w-10 !px-0 sm:!h-11 sm:!min-h-11 sm:!w-11 md:!h-10 md:!min-h-10 md:!w-11")}
              >
                <ByteIcon name="search" className="h-5 w-5" />
              </Button>

              <form
                id="header-search"
                ref={searchFormRef}
                onSubmit={submitSearch}
                role="search"
                hidden={!searchOpen}
                dir={isFa ? "rtl" : "ltr"}
                className="absolute inset-x-0 top-full border-b-2 border-ink bg-cream px-3 py-3 shadow-hard sm:px-6"
              >
                <div className="mx-auto flex w-full max-w-6xl items-center gap-2 2xl:max-w-[1280px]">
                  <Input
                    ref={searchRef}
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                    aria-label={t(searchUi, "input_aria")}
                    className="h-12 min-w-0 flex-1 bg-surface px-4 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft/70"
                  />
                  <Button
                    type="submit"
                    variant="mustard"
                    size="icon"
                    aria-label={t(searchUi, "input_aria")}
                    className="h-12 w-12 shrink-0"
                  >
                    <ByteIcon name="search" className="h-5 w-5" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={closeSearch}
                    aria-label={t(searchUi, "clear")}
                    className="h-12 w-12 shrink-0 text-brand-deep hover:bg-mustard hover:text-ink-on-accent"
                  >
                    <ByteIcon name="close" className="h-5 w-5" />
                  </Button>
                </div>
                <SearchSuggestions
                  query={searchQuery}
                  isFa={isFa}
                  onSelect={closeSearch}
                  className="mx-auto max-w-6xl"
                />
              </form>

              <CartLink className="hidden !h-10 !min-h-10 !w-11 border-2 border-border bg-secondary-background text-ink shadow-hard-sm hover:bg-mustard hover:text-ink-on-accent hover:[&>svg]:text-ink-on-accent lg:inline-flex" />

              <AccountMenu
                account={effective}
                iconOnly
                className="hidden !h-10 !min-h-10 !w-11 border-2 border-border bg-secondary-background px-0 text-ink shadow-hard-sm hover:bg-mustard hover:text-ink-on-accent lg:flex"
              />

              <Button
                type="button"
                variant="outline"
                onClick={() => setDrawerOpen(true)}
                aria-label={t(ui, "menu_open")}
                title={t(ui, "menu_open")}
                aria-expanded={drawerOpen}
                className={cn(HEADER_KEY, "!h-10 !min-h-10 !w-10 !px-0 sm:!h-11 sm:!min-h-11 sm:!w-auto sm:!px-3 md:!h-10 md:!min-h-10 lg:hidden")}
              >
                <ByteIcon name="menu" className="h-5 w-5" />
                <span className="hidden text-[11px] font-semibold sm:inline">
                  {isFa ? ui.menu_fa : ui.menu_en}
                </span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <MobileDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        currentPath={pathname}
        account={effective}
      />
    </>
  );
}
