"use client";

/**
 * BYTE public header — Rail D4 (dark retro rebuild).
 *
 * ── DESIGN LANGUAGE EXTRACTED FROM THE SITE (Rail D4 STEP 1) ────────────
 *   RecipeCard    : `border-2 border-ink bg-surface shadow-hard` where
 *                   --shadow-hard = 4px 4px 0 0 var(--color-ink); squared
 *                   (no radius); mono micro-labels; hover-lift press physics.
 *   Buttons       : `.pressable-sm` utility — hover −2px / active +2px inside
 *                   a fixed `shadow-hard-sm` (2px 2px 0 0 ink); never rounded.
 *   Admin sidebar : dark `bg-ink` surface; the ACTIVE row is a solid block
 *                   (`bg-cream text-ink`) with a 2px border — state reads by
 *                   FILL, not by a subtle tint.
 *   Filter chips  : active `bg-[var(--vertical-primary)] text-[var(--vertical-text)]`
 *                   + `border-2 border-ink`; idle `border-line bg-surface`.
 *   → Rules applied here: 2px borders everywhere, squared corners, hard
 *     (zero-blur) offset shadows, mono/micro labels, mustard (vertical)
 *     accent for state. On the DARK bar the ink offset would vanish, so the
 *     icon-square offset uses `var(--vertical-primary)` (mustard by default)
 *     — the same vertical hook the cards/chips consume.
 * ───────────────────────────────────────────────────────────────────────
 *
 * Desktop: wordmark · centered nav · action rail [?][♥][bag n][account] |
 * [EN][▤ admin]. Mobile: wordmark + [search][menu] → dark retro drawer.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Heart, LayoutGrid, Menu, Search, UserRound, X } from "lucide-react";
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
import { cn } from "@/lib/utils";
import {
  PRIMARY_NAV,
  adminHref,
  isNavActive,
  showAdminLink,
  type PrimaryNavKey,
} from "@/lib/header-nav";
import type { AccountRole, AccountView } from "@/lib/account-nav";

const JWT_ROLES: ReadonlySet<string> = new Set(["admin", "editor", "staff", "user"]);

/** 40×40 action square — cream-bordered, mustard hard offset, pressable. */
const ICON_SQUARE =
  "relative inline-flex size-10 shrink-0 items-center justify-center border-2 border-cream/70 bg-transparent text-cream " +
  "shadow-[3px_3px_0_0_var(--vertical-primary)] pressable-sm transition-colors " +
  "hover:bg-cream hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

function NavSquare({
  href,
  label,
  active,
  children,
  badge,
  className,
}: {
  href: string;
  label: string;
  active?: boolean;
  children: React.ReactNode;
  badge?: number;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(ICON_SQUARE, active && "bg-cream text-ink", className)}
    >
      {children}
      {typeof badge === "number" && badge > 0 && (
        <span
          dir="ltr"
          className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center border-2 border-ink bg-mustard px-0.5 font-mono text-[10px] font-bold leading-none text-ink shadow-hard-sm"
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

  function openSearch() {
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setSearchOpen(false);
      setDrawerOpen(true);
    } else {
      setSearchOpen(true);
    }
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
        setSearchOpen(false);
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    setSearchOpen(false);
  }

  const admin = showAdminLink(effective) ? effective : null;

  return (
    <>
      <header className="sticky top-0 z-50 border-b-2 border-ink bg-ink text-cream shadow-[0_3px_0_0_var(--color-ink)]">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6 2xl:max-w-[1280px]">
          {/* brand anchor */}
          <Link
            href="/"
            aria-label="BYTE home"
            className="flex h-10 shrink-0 items-center px-1 text-cream transition-opacity hover:opacity-85"
          >
            <ByteWordmark size={24} className="font-display text-xl font-bold sm:text-2xl" />
          </Link>

          {/* center nav */}
          <nav aria-label={t(ui, "menu_open")} className="mx-auto hidden min-w-0 items-center gap-6 lg:flex">
            {PRIMARY_NAV.map((item) => {
              const active = isNavActive(item.key, pathname);
              return (
                <Link
                  key={item.key}
                  href={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "border-b-[3px] py-2 text-sm font-semibold transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-ink",
                    active
                      ? "border-[var(--vertical-primary)] text-[var(--vertical-primary)]"
                      : "border-transparent text-cream hover:text-[var(--vertical-primary)]",
                  )}
                >
                  {navLabel[item.key]}
                </Link>
              );
            })}
          </nav>

          {/* action rail */}
          <div className="ms-auto flex shrink-0 items-center gap-2">
            {searchOpen ? (
              <form id="header-search" onSubmit={submitSearch} role="search" className="hidden items-center lg:flex">
                <div className="flex h-10 w-[min(15rem,22vw)] items-center gap-2 border-2 border-cream/70 bg-ink px-2 shadow-[3px_3px_0_0_var(--vertical-primary)] focus-within:border-[var(--vertical-primary)]">
                  <Search size={16} className="shrink-0 text-cream/70" aria-hidden />
                  <Input
                    ref={searchRef}
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                    aria-label={t(searchUi, "input_aria")}
                    className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-1 text-sm text-cream shadow-none placeholder:text-cream/50 focus-visible:border-0 focus-visible:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                    }}
                    aria-label={t(searchUi, "clear")}
                    className="shrink-0 text-cream/70 hover:text-cream"
                  >
                    <X size={15} aria-hidden />
                  </button>
                </div>
              </form>
            ) : null}

            <button
              type="button"
              onClick={() => (searchOpen ? setSearchOpen(false) : openSearch())}
              aria-label={t(ui, "search")}
              aria-expanded={searchOpen || drawerOpen}
              aria-controls={searchOpen ? "header-search" : "mobile-site-search"}
              className={ICON_SQUARE}
            >
              <Search size={18} aria-hidden />
            </button>

            <NavSquare
              href="/favorites"
              label={`${t(favs, "label")} (${favCount})`}
              active={pathname === "/favorites"}
              badge={favCount}
              className="hidden md:inline-flex"
            >
              <Heart size={18} aria-hidden />
            </NavSquare>

            <CartLink className="!size-10 !shrink-0 !rounded-none !border-2 !border-cream/70 !bg-transparent !text-cream !shadow-[3px_3px_0_0_var(--vertical-primary)] pressable-sm hover:!bg-cream hover:!text-ink" />

            {effective ? (
              <AccountMenu account={effective} className="hidden !h-10 !rounded-none !border-2 !border-cream/70 !bg-transparent !text-cream !shadow-[3px_3px_0_0_var(--vertical-primary)] pressable-sm hover:!bg-cream hover:!text-ink md:flex" />
            ) : (
              <NavSquare href="/login" label={t(auth, "signin_aria")} active={pathname === "/login" || pathname === "/register"} className="hidden md:inline-flex">
                <UserRound size={18} aria-hidden />
              </NavSquare>
            )}

            <span aria-hidden className="mx-1 hidden h-8 border-s-2 border-cream/30 lg:block" />

            <button
              type="button"
              onClick={toggle}
              aria-label={t(ui, "switch_lang")}
              className={cn(ICON_SQUARE, "hidden font-mono text-xs font-bold sm:inline-flex")}
            >
              {isFa ? "FA" : "EN"}
            </button>

            {admin && (
              <Link
                href={adminHref(admin)}
                aria-label={isFa ? "پنل مدیریت" : "Admin panel"}
                className="hidden size-10 shrink-0 items-center justify-center border-2 border-ink bg-mustard text-ink shadow-[3px_3px_0_0_var(--vertical-primary)] pressable-sm transition-colors hover:bg-brand hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-ink sm:inline-flex"
              >
                <LayoutGrid size={18} aria-hidden />
              </Link>
            )}

            <div className="hidden lg:block">
              <ThemeSwitch className="!h-10 !w-14 !rounded-none !border-2 !border-cream/70" />
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t(ui, "menu_open")}
              aria-expanded={drawerOpen}
              className={cn(ICON_SQUARE, "lg:hidden")}
            >
              {drawerOpen ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
            </button>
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
