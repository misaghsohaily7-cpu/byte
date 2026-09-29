"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Heart, Menu, Search, UserRound, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI } from "@/data/client";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { CartLink } from "@/components/layout/cart-link";
import { AccountMenu } from "@/components/layout/account-menu";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AccountRole, AccountView } from "@/lib/account-nav";

/**
 * BYTE site header — Rail F6.
 *
 * Desktop: wordmark · centered primary navigation · compact action rail.
 * Search expands in place (Ctrl/Cmd+K and / focus it); mobile search lives
 * at the top of the Radix Sheet. Theme-aware glass uses the existing cream
 * token, so light/dark mode both keep readable contrast. Vertical active
 * borders and focus rings inherit Rail F4's html[data-vertical] variables.
 *
 * N1 account truth remains server-resolved (PublicShell → resolveAccount);
 * client status only hides a signed-out snapshot or supplies a mid-session
 * JWT fallback until the next server refresh.
 */
const JWT_ROLES: ReadonlySet<string> = new Set(["admin", "editor", "staff", "user"]);

function IconKey({
  href,
  label,
  active,
  children,
  className,
}: {
  href: string;
  label: string;
  active?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Button
      asChild
      variant="outline"
      size="icon"
      className={cn(
        "relative size-12 shrink-0 rounded-none border-2 border-ink bg-surface text-ink shadow-hard-sm pressable-sm",
        "hover:bg-surface-dim focus-visible:ring-[var(--vertical-accent)]",
        active && "bg-[var(--vertical-muted)] text-[var(--vertical-primary)]",
        className,
      )}
    >
      <Link href={href} aria-label={label} aria-current={active ? "page" : undefined}>
        {children}
      </Link>
    </Button>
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
  const { count } = useFavorites();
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
            }
          : null);

  const nav = [
    { key: "recipes", to: "/recipes", label: t(ui, "recipes") },
    { key: "products", to: "/shop", label: t(ui, "products") },
    { key: "articles", to: "/log", label: t(ui, "articles") },
    { key: "club", to: "/club", label: isFa ? clubUi.title_fa : clubUi.title_en },
    { key: "tools", to: "/tools", label: t(ui, "tools") },
  ];

  function openSearch() {
    if (window.matchMedia("(max-width: 639px)").matches) {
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
      const typing = target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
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

  return (
    <>
      <header className="sticky top-0 z-50 border-b-2 border-ink bg-cream text-ink shadow-hard-sm">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          {/* Left — persistent brand anchor */}
          <Link
            href="/"
            aria-label="BYTE home"
            className="flex min-h-12 shrink-0 items-center px-1 transition-opacity hover:opacity-80"
          >
            <ByteWordmark size={24} className="font-display text-xl font-bold sm:text-2xl" />
          </Link>

          {/* Center — primary routes */}
          <nav aria-label={t(ui, "menu_open")} className="mx-auto hidden min-w-0 items-center justify-center gap-1 lg:flex">
            {nav.map((item) => {
              const active = item.key === "recipes"
                ? pathname.startsWith("/recipes")
                : item.key === "articles"
                  ? pathname.startsWith("/log") || pathname.startsWith("/tags")
                  : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.key}
                  href={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "nav-active min-h-12 border-b-2 border-transparent px-3 py-2 font-mono text-xs font-bold uppercase tracking-widest transition-colors",
                    "hover:border-[var(--vertical-primary)] hover:text-[var(--vertical-primary)]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-accent)]",
                    active && "border-[var(--vertical-primary)] text-[var(--vertical-primary)]",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right — expanding search + quick actions */}
          <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            {searchOpen ? (
              <form id="header-search" onSubmit={submitSearch} role="search" className="hidden items-center sm:flex">
                <div className="flex h-12 w-[min(16rem,22vw)] items-center gap-2 border-2 border-ink bg-surface px-2 shadow-hard-sm transition-colors focus-within:border-[var(--vertical-primary)] focus-within:ring-2 focus-within:ring-[var(--vertical-accent)]/40">
                  <Search size={16} className="shrink-0 text-ink-soft" aria-hidden />
                  <Input
                    ref={searchRef}
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                    aria-label={t(searchUi, "input_aria")}
                    className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-1 text-sm text-ink shadow-none placeholder:text-ink-soft/70 focus-visible:border-0 focus-visible:ring-0"
                  />
                  <Button type="button" variant="ghost" size="icon" onClick={() => { setSearchOpen(false); setSearchQuery(""); }} aria-label={t(searchUi, "clear")} className="size-8 rounded-none text-ink-soft hover:text-ink">
                    <X size={15} aria-hidden />
                  </Button>
                </div>
              </form>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => (searchOpen ? setSearchOpen(false) : openSearch())}
              aria-label={t(ui, "search")}
              aria-expanded={searchOpen || drawerOpen}
              aria-controls={searchOpen ? "header-search" : "mobile-site-search"}
              className="size-12 shrink-0 rounded-none border-2 border-ink bg-surface text-ink shadow-hard-sm pressable-sm hover:bg-surface-dim focus-visible:ring-[var(--vertical-accent)]"
            >
              <Search size={18} aria-hidden />
            </Button>

            <IconKey href="/favorites" label={`${t(favs, "label")} (${count})`} active={pathname === "/favorites"} className="hidden md:inline-flex">
              <span className="relative"><Heart size={18} aria-hidden />{count > 0 && <span className="absolute -end-3 -top-3 min-w-4 rounded-full bg-[var(--vertical-primary)] px-1 text-center text-[9px] font-bold text-[var(--vertical-text)]">{count}</span>}</span>
            </IconKey>
            <CartLink className="!size-12 !rounded-none !border-2 !border-ink !bg-surface !shadow-hard-sm hover:!bg-surface-dim" />
            {effective ? (
              <AccountMenu account={effective} className="hidden !h-12 !rounded-none !border-2 !border-ink !bg-surface px-3 text-ink shadow-hard-sm pressable-sm hover:!bg-surface-dim md:flex" />
            ) : (
              <IconKey href="/login" label={t(auth, "signin_aria")} active={pathname === "/login" || pathname === "/register"} className="hidden md:inline-flex">
                <UserRound size={18} aria-hidden />
              </IconKey>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggle}
              aria-label={t(ui, "switch_lang")}
              className="hidden h-12 min-w-12 rounded-none border-2 border-ink bg-surface px-3 font-mono text-xs font-bold uppercase text-ink shadow-hard-sm pressable-sm hover:bg-surface-dim focus-visible:ring-[var(--vertical-accent)] sm:inline-flex"
            >
              {isFa ? ui.toggle_to_en : ui.toggle_to_fa}
            </Button>
            <div className="hidden sm:block"><ThemeSwitch className="!h-12 !w-[4rem] !rounded-none !border-2 !border-ink" /></div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setDrawerOpen(true)}
              aria-label={t(ui, "menu_open")}
              aria-expanded={drawerOpen}
              className="size-12 rounded-none border-2 border-ink bg-surface text-ink shadow-hard-sm pressable-sm hover:bg-surface-dim focus-visible:ring-[var(--vertical-accent)] lg:hidden"
            >
              {drawerOpen ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
            </Button>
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
