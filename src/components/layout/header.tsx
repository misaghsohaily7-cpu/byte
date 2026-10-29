"use client";

/** Warm BYTE navigation shared by the desktop header and compact menu. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { AccountMenu } from "@/components/layout/account-menu";
import { ThemeSwitch } from "@/components/theme-switch";
import { Input } from "@/components/ui/input";
import { SearchSuggestions } from "@/components/search/search-suggestions";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { cn } from "@/lib/utils";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import {
  PRIMARY_NAV,
  getHeaderSubmenuItems,
  isNavActive,
  type HeaderSubmenuItem,
  type PrimaryNavKey,
} from "@/lib/header-nav";
import type { AccountView } from "@/lib/account-nav";

const HEADER_KEY =
  "relative inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 border-2 border-ink bg-surface px-2 text-ink shadow-hard-sm pressable-sm transition-colors hover:bg-mustard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand hover:text-ink-on-accent";
const HEADER_DROPDOWN = "byte-dropdown-panel min-w-52 max-w-[calc(100vw-1rem)] p-1 font-mono text-start";
const BRAND_PALETTE_PIXELS = ["cooking", "mustard", "brand", "health", "blue", "crust"] as const;

const NAV_ITEM_ICONS: Record<NonNullable<HeaderSubmenuItem["icon"]>, ByteIconName> = {
  recipes: "recipes",
  products: "shop",
  articles: "articles",
  club: "club",
  tools: "tools",
  about: "about",
  contact: "contact",
};

function HeaderDropdown({
  label,
  href,
  icon,
  active,
  items,
  isFa,
  pathname,
  navKey,
  description,
  className,
}: {
  label: string;
  href: string;
  icon: ByteIconName | null;
  active: boolean;
  items: HeaderSubmenuItem[];
  isFa: boolean;
  pathname: string;
  navKey?: PrimaryNavKey;
  description?: { fa: string; en: string };
  className?: string;
}) {
  const [dismissed, setDismissed] = useState(false);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const dir = isFa ? "rtl" : "ltr";
  const isToolsMenu = navKey === "tools";
  const isVerticalMenu = items.some((item) => item.verticalColor);
  const toolGroups: Array<{ heading: HeaderSubmenuItem; items: HeaderSubmenuItem[] }> = [];
  let currentToolGroup: (typeof toolGroups)[number] | null = null;
  if (isToolsMenu) {
    for (const item of items) {
      if (item.kind === "heading") {
        currentToolGroup = { heading: item, items: [] };
        toolGroups.push(currentToolGroup);
      } else if (currentToolGroup) {
        currentToolGroup.items.push(item);
      }
    }
  }

  function itemContent(item: HeaderSubmenuItem) {
    const ToolIcon = item.calculatorIcon ? CALCULATOR_ICONS[item.calculatorIcon] : null;
    return (
      <>
        {item.verticalColor ? (
          <span
            aria-hidden
            data-vertical={item.verticalColor}
            className="size-2 shrink-0 border border-ink bg-[var(--vertical-primary)]"
          />
        ) : ToolIcon ? (
          <ToolIcon aria-hidden className="size-4 shrink-0" />
        ) : item.icon ? (
          <ByteIcon name={NAV_ITEM_ICONS[item.icon]} className="size-4 shrink-0" />
        ) : null}
        <span className="min-w-0 flex-1 text-start">{item.label}</span>
        {item.status && (
          <span className="shrink-0 border border-ink/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-ink-soft">
            {item.status}
          </span>
        )}
      </>
    );
  }

  return (
    <div
      dir={dir}
      className="group/header-dropdown relative"
      onPointerEnter={() => setDismissed(false)}
      onFocusCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDismissed(false);
      }}
      onClickCapture={(event) => {
        const target = event.target;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(target instanceof Element)) return;
        const link = target.closest("a[href]");
        if (link && link.getAttribute("target") !== "_blank" && !link.hasAttribute("download")) setDismissed(true);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !dismissed) {
          setDismissed(true);
          triggerRef.current?.focus();
        }
      }}
    >
      <Link
        ref={triggerRef}
        href={href}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        title={label}
        className={cn(
          HEADER_KEY,
          "group/trigger px-2 text-[11px] xl:px-2 2xl:px-3",
          active && "translate-x-0.5 translate-y-0.5 bg-mustard shadow-none",
          className,
        )}
      >
        {icon && <ByteIcon name={icon} className="size-5" />}
        <span className="text-[11px] font-semibold">{label}</span>
        <ByteIcon
          name="down"
          className="size-3.5 transition-transform duration-200 group-hover/header-dropdown:rotate-180 group-focus-within/header-dropdown:rotate-180"
        />
      </Link>
      <div aria-hidden={dismissed || undefined} style={{ perspective: "900px" }} className={cn("invisible pointer-events-none fixed inset-x-3 top-[3.25rem] z-[60] mx-auto w-auto max-w-none opacity-0 transition-[opacity,visibility] duration-150", !dismissed && "group-hover/header-dropdown:pointer-events-auto group-hover/header-dropdown:visible group-hover/header-dropdown:opacity-100 group-focus-within/header-dropdown:pointer-events-auto group-focus-within/header-dropdown:visible group-focus-within/header-dropdown:opacity-100")}>
        <div className={cn(
          HEADER_DROPDOWN,
          "origin-top max-h-[calc(100dvh-3.75rem)] w-full overflow-y-auto p-0 transform-gpu -translate-y-1 -rotate-x-2 scale-[0.99] opacity-0 transition-[transform,opacity] duration-200 ease-out motion-reduce:transform-none motion-reduce:transition-none",
          !dismissed && "group-hover/header-dropdown:translate-y-0 group-hover/header-dropdown:rotate-x-0 group-hover/header-dropdown:scale-100 group-hover/header-dropdown:opacity-100 group-focus-within/header-dropdown:translate-y-0 group-focus-within/header-dropdown:rotate-x-0 group-focus-within/header-dropdown:scale-100 group-focus-within/header-dropdown:opacity-100",
        )} role="group" aria-label={`${label} submenu`}>
          <div className="flex min-h-14 items-center justify-between gap-4 border-b-2 border-ink bg-ink px-4 py-3 text-cream sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {icon ? <ByteIcon name={icon} className="size-5 shrink-0 text-mustard" /> : <span aria-hidden className="size-2 shrink-0 border border-mustard bg-mustard" />}
              <span className="truncate font-display text-base font-bold sm:text-lg">{label}</span>
            </div>
            <span aria-hidden className="hidden shrink-0 grid-cols-3 gap-0.5 sm:grid">
              {BRAND_PALETTE_PIXELS.map((token) => (
                <i key={token} data-vertical={token} className="size-2 bg-[var(--vertical-primary)]" />
              ))}
            </span>
          </div>
          {description && (
            <p className="mx-4 mt-4 border-s-4 border-mustard bg-cream px-4 py-3 text-start text-sm leading-7 text-ink-soft sm:mx-6">
              {isFa ? description.fa : description.en}
            </p>
          )}
          {isToolsMenu ? (
            <div className="pb-3">
              {items.find((item) => item.key === "all-tools")?.href && (
                <div className="px-4 pt-4 sm:px-6">
                  <Link
                    href="/tools"
                    aria-current={pathname === "/tools" ? "page" : undefined}
                    className="byte-dropdown-option flex min-h-12 items-center justify-center border-2 border-ink bg-mustard px-4 text-sm font-bold text-ink-on-accent shadow-hard-sm"
                  >
                    {items.find((item) => item.key === "all-tools")?.label}
                  </Link>
                </div>
              )}
              <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-3 xl:p-8">
                {toolGroups.map((group) => (
                  <section key={group.heading.key} className="min-w-0 border-2 border-ink bg-cream/70 p-3 shadow-hard-xs sm:p-4">
                    <h3 className="mb-3 border-b-2 border-line px-1 pb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                      {group.heading.label}
                    </h3>
                    <div className="grid auto-rows-fr grid-cols-2 gap-2">
                      {group.items.map((item) => item.href ? (
                        <Link
                          key={item.key}
                          href={item.href}
                          aria-current={pathname === item.href ? "page" : undefined}
                          className="byte-dropdown-option flex min-h-12 min-w-0 items-center gap-2 border-2 border-ink bg-surface px-2 py-2 text-start text-xs font-semibold text-ink shadow-hard-xs"
                        >
                          {itemContent(item)}
                        </Link>
                      ) : (
                        <span key={item.key} aria-disabled="true" className="flex min-h-12 min-w-0 items-center gap-2 border-2 border-ink/20 bg-cream px-2 py-2 text-start text-xs text-ink-soft opacity-70">
                          {itemContent(item)}
                        </span>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          ) : (
            isVerticalMenu ? (
              <div className="space-y-3 p-4 sm:p-6 xl:p-8">
                {items.filter((item) => !item.verticalColor).map((item) => item.href ? (
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className="byte-dropdown-option inline-flex min-h-10 items-center gap-2 border-2 border-ink bg-mustard px-3 py-2 text-start text-sm font-bold text-ink-on-accent shadow-hard-sm"
                  >
                    {itemContent(item)}
                  </Link>
                ) : null)}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                  {items.filter((item) => item.verticalColor).map((item) => item.href ? (
                    <Link
                      key={item.key}
                      href={item.href}
                      aria-current={pathname === item.href ? "page" : undefined}
                      className="byte-dropdown-option flex min-h-11 min-w-0 items-center gap-2 border-2 border-ink bg-surface px-2 py-2 text-start text-xs font-semibold text-ink shadow-hard-xs sm:text-sm"
                    >
                      {itemContent(item)}
                    </Link>
                  ) : null)}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-3 xl:p-8">
                {items.map((item) => item.href ? (
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className="byte-dropdown-option flex min-h-16 min-w-0 items-center gap-3 border-2 border-ink bg-surface px-4 py-3 text-start text-sm font-semibold text-ink shadow-hard-sm"
                  >
                    {itemContent(item)}
                  </Link>
                ) : (
                  <span key={item.key} aria-disabled="true" className="flex min-h-16 min-w-0 items-center gap-3 border-2 border-ink/20 bg-cream px-4 py-3 text-start text-sm text-ink-soft opacity-70">
                    {itemContent(item)}
                  </span>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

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
  const [previousPathname, setPreviousPathname] = useState(pathname);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const searchFormRef = useRef<HTMLFormElement>(null);

  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    setSearchOpen(false);
    setSearchQuery("");
  }

  useEffect(() => {
    let cancelled = false;
    const sessionId = session?.user?.id;
    if (status === "authenticated" && sessionId) {
      void fetch("/api/me/navigation", { cache: "no-store" })
        .then(async (response) => response.ok ? response.json() as Promise<AccountView> : null)
        .then((value) => {
          if (!cancelled) setResolvedAccount(value ? { sessionId, account: value } : null);
        })
        .catch(() => { if (!cancelled) setResolvedAccount(null); });
    }
    return () => { cancelled = true; };
  }, [status, session?.user?.id]);

  const sessionId = session?.user?.id;
  const effective = status === "authenticated" && resolvedAccount && sessionId === resolvedAccount.sessionId
    ? resolvedAccount.account
    : null;

  const navLabel: Record<PrimaryNavKey, string> = {
    recipes: t(ui, "recipes"),
    products: t(ui, "products"),
    articles: t(ui, "articles"),
    club: isFa ? clubUi.title_fa : clubUi.title_en,
    tools: t(ui, "tools"),
  };
  const navIcon: Record<PrimaryNavKey, ByteIconName> = {
    recipes: "recipes",
    products: "shop",
    articles: "articles",
    club: "club",
    tools: "tools",
  };
  function openSearch() {
    setDrawerOpen(false);
    setSearchOpen(true);
  }

  function closeSearch() {
    setSearchOpen(false);
    setSearchQuery("");
  }

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (searchFormRef.current?.contains(target) || searchTriggerRef.current?.contains(target))
      ) return;
      setSearchOpen(false);
      setSearchQuery("");
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [searchOpen]);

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
      } else if (event.key === "Escape" && searchOpen) {
        closeSearch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    closeSearch();
  }

  return (
    <>
      <header className="sticky top-0 z-50 border-b-2 border-ink bg-cream text-ink shadow-[0_3px_0_0_var(--color-ink)]">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-1 px-3 sm:gap-3 sm:px-6 2xl:max-w-[1280px]">
          {/* brand anchor */}
          <Link
            href="/"
            aria-label="BYTE home"
            className="byte-logo-trigger flex h-14 shrink-0 items-center gap-2 border-2 border-transparent px-1 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ByteBrandLogo animated />
          </Link>

          {/* center nav */}
          <nav aria-label={t(ui, "menu_open")} className="mx-auto hidden min-w-0 items-center gap-1 xl:flex 2xl:gap-2">
            {PRIMARY_NAV.map((item) => {
              const active = isNavActive(item.key, pathname);
              return (
                <HeaderDropdown
                  key={item.key}
                  label={navLabel[item.key]}
                  href={item.to}
                  icon={navIcon[item.key]}
                  active={active}
                  items={getHeaderSubmenuItems(item.key, isFa, verticals)}
                  isFa={isFa}
                  pathname={pathname}
                  navKey={item.key}
                  description={item.key === "club" ? {
                    fa: "بایت‌کلاب مسیر یادگیری عمیق‌تر، محتوای ویژه و ابزارهای کاربردی دنیای غذا را برای اعضا فراهم می‌کند.",
                    en: "BYTE Club brings members deeper learning, exclusive content, and practical tools for food culture.",
                  } : undefined}
                  className="px-2 text-[11px] xl:px-2 2xl:px-3"
                />
              );
            })}
            <HeaderDropdown
              label={t(ui, "us")}
              href="/about"
              icon={null}
              active={pathname === "/about" || pathname.startsWith("/about/") || pathname === "/contact" || pathname.startsWith("/contact/")}
              items={[
                { key: "about", href: "/about", label: t(ui, "about_us"), icon: "about" },
                { key: "contact", href: "/contact", label: t(ui, "contact_us"), icon: "contact" },
              ]}
              isFa={isFa}
              pathname={pathname}
              description={{
                fa: "بایت فرهنگ غذا را با دانش، دستورهای آزموده و ابزارهای کاربردی به بخشی از زندگی روزمره تبدیل می‌کند.",
                en: "BYTE brings food culture into everyday life through knowledge, tested recipes, and practical tools.",
              }}
              className="px-2 text-[11px] xl:px-2 2xl:px-3"
            />
          </nav>

          {/* action rail */}
          <div className="ms-auto shrink-0">
            <div dir="ltr" className="flex items-center gap-1 sm:gap-2">
              <ThemeSwitch className="!h-9 !w-12 !border-2 !border-ink" />

              <button
                type="button"
                onClick={toggle}
                aria-label={t(ui, "switch_lang")}
                title={t(ui, "switch_lang")}
                className={cn(HEADER_KEY, "!h-10 !min-h-10 !w-10 !px-0")}
              >
                <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-wider">
                  {isFa ? "EN" : "FA"}
                </span>
              </button>

              <button
                type="button"
                ref={searchTriggerRef}
                onClick={() => (searchOpen ? closeSearch() : openSearch())}
                aria-label={t(ui, "search")}
                aria-expanded={searchOpen}
                aria-controls="header-search"
                title={t(ui, "search")}
                className={cn(HEADER_KEY, "!h-10 !min-h-10 !w-10 !px-0")}
              >
                <ByteIcon name="search" className="h-5 w-5" />
              </button>

              <form
                id="header-search"
                ref={searchFormRef}
                onSubmit={submitSearch}
                role="search"
                hidden={!searchOpen}
                dir={isFa ? "rtl" : "ltr"}
                className="absolute inset-x-0 top-full border-b-2 border-ink bg-cream px-3 py-3 shadow-hard sm:px-6"
              >
                <div className="mx-auto flex h-12 w-full max-w-6xl items-center gap-2 surface-raised-sm px-3 2xl:max-w-[1280px]">
                  <ByteIcon name="search" className="h-6 w-6" />
                  <Input
                    ref={searchRef}
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                    aria-label={t(searchUi, "input_aria")}
                    className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-1 text-sm text-ink shadow-none placeholder:text-ink-soft/70 focus-visible:border-0 focus-visible:ring-0"
                  />
                  <button
                    type="button"
                    onClick={closeSearch}
                    aria-label={t(searchUi, "clear")}
                    className="pressable-sm m-0.5 flex size-11 shrink-0 items-center justify-center border-2 border-ink bg-surface text-brand-deep shadow-hard-sm transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <ByteIcon name="close" className="h-6 w-6" />
                  </button>
                </div>
                <SearchSuggestions
                  query={searchQuery}
                  isFa={isFa}
                  onSelect={closeSearch}
                  className="mx-auto max-w-6xl"
                />
              </form>

              <AccountMenu
                account={effective}
                iconOnly
                className="hidden !h-10 !w-10 !rounded-none !border-2 !border-ink !bg-surface !px-0 !text-ink !shadow-hard-sm pressable-sm hover:!bg-mustard xl:flex"
              />

              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={t(ui, "menu_open")}
                title={t(ui, "menu_open")}
                aria-expanded={drawerOpen}
                className={cn(HEADER_KEY, "!h-10 !min-h-10 !w-10 !px-0 xl:hidden")}
              >
                <ByteIcon name="menu" className="h-5 w-5" />
                <span className="hidden text-[11px] font-semibold sm:inline">
                  {isFa ? ui.menu_fa : ui.menu_en}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentPath={pathname}
        account={effective}
      />
    </>
  );
}
