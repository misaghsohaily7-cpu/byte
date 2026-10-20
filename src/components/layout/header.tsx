"use client";

/** Warm BYTE navigation shared by the desktop header and compact menu. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI } from "@/data/client";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { CartLink } from "@/components/layout/cart-link";
import { AccountMenu } from "@/components/layout/account-menu";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { ThemeSwitch } from "@/components/theme-switch";
import { Input } from "@/components/ui/input";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { cn } from "@/lib/utils";
import {
  PRIMARY_NAV,
  isNavActive,
  type PrimaryNavKey,
} from "@/lib/header-nav";
import type { AccountRole, AccountView } from "@/lib/account-nav";

const JWT_ROLES: ReadonlySet<string> = new Set(["admin", "editor", "staff", "user"]);

const HEADER_KEY =
  "relative inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 border-2 border-ink bg-surface px-2 text-ink shadow-hard-sm pressable-sm transition-colors hover:bg-mustard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand hover:text-ink-on-accent";

function HeaderKey({
  href,
  label,
  icon,
  active,
  badge,
  iconOnly = false,
  iconClassName,
  className,
}: {
  href: string;
  label: string;
  icon: ByteIconName;
  active?: boolean;
  badge?: number;
  iconOnly?: boolean;
  iconClassName?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={typeof badge === "number" && badge > 0 ? `${label} (${badge})` : label}
      title={label}
      aria-current={active ? "page" : undefined}
      className={cn(HEADER_KEY, active && "translate-x-0.5 translate-y-0.5 bg-mustard shadow-none", className)}
    >
      <ByteIcon name={icon} className={cn("h-5 w-5", iconClassName)} />
      {!iconOnly && <span className="text-[11px] font-semibold">{label}</span>}
      {typeof badge === "number" && badge > 0 && (
        <span
          dir="ltr"
          className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center border-2 border-ink bg-mustard px-0.5 font-mono text-[10px] font-bold leading-none text-ink-on-accent shadow-hard-sm"
        >
          {badge}
        </span>
      )}
    </Link>
  );
}

export function Header({ account }: { account?: AccountView | null }) {
  const { t, isFa, toggle } = useLanguage();
  const ui = UI.header as Record<string, string>;
  const clubUi = UI.club as Record<string, string>;
  const searchUi = UI.search as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const pathname = usePathname();
  const router = useRouter();
  const { count: favCount } = useFavorites();
  const { status, data: session } = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const effective: AccountView | null =
    status === "unauthenticated"
      ? null
      : account ??
        (status === "authenticated" && session?.user
          ? {
              role: (JWT_ROLES.has(session.user.role) ? session.user.role : "user") as AccountRole,
              isPartner: false,
              email: session.user.email ?? "",
              isCreator: session.user.role === "influencer",
            }
          : null);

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
            className="flex h-11 shrink-0 items-center gap-2 border-2 border-transparent px-1 text-ink transition-colors hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <PixelCrumb decorative size={28} />
            <ByteWordmark size={24} className="font-display text-xl font-bold sm:text-2xl" />
          </Link>

          {/* center nav */}
          <nav aria-label={t(ui, "menu_open")} className="mx-auto hidden min-w-0 items-center gap-1 xl:flex 2xl:gap-2">
            {PRIMARY_NAV.map((item) => {
              const active = isNavActive(item.key, pathname);
              return (
                <HeaderKey
                  key={item.key}
                  href={item.to}
                  label={navLabel[item.key]}
                  icon={navIcon[item.key]}
                  active={active}
                  className="px-2 text-[11px] xl:px-2 2xl:px-3"
                />
              );
            })}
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
                    className="shrink-0 text-ink-soft hover:text-brand"
                  >
                    <ByteIcon name="close" className="h-6 w-6" />
                  </button>
                </div>
              </form>

              {effective ? (
                <AccountMenu
                  account={effective}
                  iconOnly
                  className="hidden !h-10 !w-10 !rounded-none !border-2 !border-ink !bg-surface !px-0 !text-ink !shadow-hard-sm pressable-sm hover:!bg-mustard xl:flex"
                />
              ) : (
                <HeaderKey
                  href="/login"
                  label={t(auth, "signin_short")}
                  icon="account"
                  active={pathname === "/login" || pathname === "/register"}
                  iconOnly
                  className="hidden !h-10 !min-h-10 !w-10 !px-0 xl:inline-flex"
                />
              )}

              <CartLink
                className="!h-10 !w-10 !shrink-0 !rounded-none !border-2 !border-ink !bg-surface !p-0 !text-ink !shadow-hard-sm pressable-sm hover:!bg-mustard hover:!text-ink-on-accent hover:[&>svg]:!text-ink-on-accent hidden xl:inline-flex"
              />

              <HeaderKey
                href="/favorites"
                label={t(favs, "label")}
                icon="favorites"
                active={pathname === "/favorites"}
                badge={favCount}
                iconOnly
                iconClassName="text-brand"
                className="!h-10 !min-h-10 !w-10 !px-0 hidden xl:inline-flex"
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
