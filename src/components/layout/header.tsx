"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Heart, LogOut, Menu, Search, UserRound } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI } from "@/data/client";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { CartLink } from "@/components/layout/cart-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { RetroButton } from "@/components/retro/retro-button";
import { cn } from "@/lib/utils";
import { useState } from "react";

/**
 * BYTE header (CHANGE 2): logo + 5 primary sections —
 * HOME · RECIPES · ARTICLES · PRODUCTS · TOOLS — plus the action rail:
 * favorites ♥ / search / FA-EN / hamburger. Worlds live in the drawer's
 * secondary chip row, the footer sitemap and /recipes filter chips.
 */
export function Header() {
  const { t, isFa, toggle } = useLanguage();
  const ui = UI.header as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const pathname = usePathname();
  const router = useRouter();
  const { count } = useFavorites();
  const { data: session, status } = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const user = session?.user ?? null;
  const initials = user?.name
    ? user.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    : (user?.email?.[0] ?? "").toUpperCase();

  const NAV = [
    { key: "home", to: "/", active: pathname === "/" },
    { key: "recipes", to: "/recipes", active: pathname.startsWith("/recipes") },
    {
      key: "articles",
      to: "/log",
      active: pathname.startsWith("/log") || pathname.startsWith("/tags"),
    },
    { key: "products", to: "/shop", active: pathname.startsWith("/shop") },
    { key: "tools", to: "/tools", active: pathname.startsWith("/tools") },
  ] as const;

  return (
    <>
      <header className="sticky top-0 z-50 border-b-2 border-ink bg-cream">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          {/* logo */}
          <Link
            href="/"
            aria-label="BYTE home"
            className="flex min-h-12 items-center gap-2 rounded-none px-1 py-2 outline-ring/50 hover:bg-surface-dim"
          >
            <span
              dir="ltr"
              className="inline-block font-display text-xl font-bold tracking-tight sm:text-2xl"
            >
              BYTE<span className="text-brand">.</span>
            </span>
            <span aria-hidden className="hidden h-2.5 w-2.5 animate-blink bg-brand sm:inline-block" />
          </Link>

          {/* desktop nav — 5 primary sections */}
          <nav aria-label={t(ui, "menu_open")} className="hidden items-center gap-1 lg:flex">
            {NAV.map((item) => (
              <Link
                key={item.key}
                href={item.to}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "border-2 border-ink px-3 py-2 font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm transition-colors",
                  item.active ? "bg-ink text-cream" : "bg-surface text-ink hover:bg-surface-dim",
                )}
              >
                {t(ui, item.key)}
              </Link>
            ))}
          </nav>

          {/* actions */}
          <div className="flex items-center gap-2">
            <Link
              href="/favorites"
              aria-label={`${t(favs, "label")} (${count})`}
              aria-current={pathname === "/favorites" ? "page" : undefined}
              className={cn(
                "relative hidden h-12 w-12 items-center justify-center border-2 border-ink shadow-hard-sm md:flex",
                pathname === "/favorites"
                  ? "bg-ink text-cream"
                  : "bg-surface hover:bg-surface-dim",
              )}
            >
              <Heart
                className={cn("h-4 w-4", count > 0 && "fill-brand text-brand")}
                aria-hidden
              />
              {count > 0 && (
                <span className="absolute -top-1.5 -end-1.5 flex h-5 min-w-5 items-center justify-center border border-ink bg-brand px-0.5 font-mono text-[10px] font-bold leading-none text-surface" dir="ltr">
                  {String(count).padStart(2, "0")}
                </span>
              )}
            </Link>
            {/* P1 — cart → /cart, client-mounted count badge (hidden at 0) */}
            <CartLink className="shrink-0" />
            <Link
              href="/search"
              aria-label={t(ui, "search")}
              aria-current={pathname === "/search" ? "page" : undefined}
              className={cn(
                "flex h-12 w-12 items-center justify-center border-2 border-ink shadow-hard-sm",
                pathname === "/search"
                  ? "bg-ink text-cream"
                  : "bg-surface hover:bg-surface-dim",
              )}
            >
              <Search className="h-4 w-4" aria-hidden />
            </Link>
            {/* BYTE.ID — sign-in key / account dropdown (CHANGE 5 / C5-1) */}
            {status === "loading" ? (
              <span
                aria-hidden
                className="hidden h-12 w-12 items-center justify-center border-2 border-ink bg-surface shadow-hard-sm md:flex"
              >
                <span className="h-3 w-3 animate-blink bg-surface-dim" />
              </span>
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${t(auth, "account")}: ${user.name || user.email}`}
                    aria-current={
                      pathname === "/me" ? "page" : undefined
                    }
                    className="hidden h-12 w-12 items-center justify-center border-2 border-ink bg-mustard shadow-hard-sm hover:bg-mustard/90 active:translate-x-0.5 active:translate-y-0.5 md:flex"
                  >
                    <span
                      dir="ltr"
                      className="font-mono text-xs font-bold tracking-wider text-ink"
                    >
                      {initials}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={8}
                  className="rounded-none border-2 border-ink bg-cream font-mono shadow-hard"
                >
                  <DropdownMenuLabel className="font-mono">
                    <span className="block truncate font-bold">{user.name || t(auth, "account")}</span>
                    <span dir="ltr" className="block truncate text-[10px] font-normal text-ink-soft">
                      {user.email}
                    </span>
                    {user.role === "staff" && (
                      <span className="mt-1 inline-block border border-ink bg-mustard px-1.5 py-0.5 font-pixel text-[8px] leading-none text-ink">
                        {t(auth, "role_staff")}
                      </span>
                    )}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-ink/20" />
                  <DropdownMenuItem
                    asChild
                    className="rounded-none font-mono text-xs font-bold uppercase tracking-widest focus:bg-surface-dim"
                  >
                    <Link href="/me">
                      <UserRound className="h-4 w-4" aria-hidden />
                      {t(auth, "profile")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={(event) => {
                      event.preventDefault();
                      void signOut({ redirect: false }).then(() => router.push("/"));
                    }}
                    aria-label={t(auth, "signout_aria")}
                    className="rounded-none font-mono text-xs font-bold uppercase tracking-widest text-brand-deep focus:bg-surface-dim"
                  >
                    <LogOut className="h-4 w-4" aria-hidden />
                    {t(auth, "signout")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                href="/login"
                aria-label={t(auth, "signin_aria")}
                aria-current={pathname === "/login" || pathname === "/register" ? "page" : undefined}
                className={cn(
                  "hidden h-12 w-12 items-center justify-center border-2 border-ink shadow-hard-sm md:flex",
                  pathname === "/login" || pathname === "/register"
                    ? "bg-ink text-cream"
                    : "bg-surface hover:bg-surface-dim",
                )}
              >
                <UserRound className="h-4 w-4" aria-hidden />
              </Link>
            )}
            <RetroButton
              tone="secondary"
              onClick={toggle}
              aria-label={t(ui, "switch_lang")}
              className="hidden h-12 min-w-16 px-3 font-mono text-sm md:inline-flex"
            >
              {isFa ? ui.toggle_to_en : ui.toggle_to_fa}
            </RetroButton>
            {/* THE SWITCH — warm night mode (R6 STEP A; desktop + mobile rail) */}
            <ThemeSwitch />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t(ui, "menu_open")}
              aria-expanded={drawerOpen}
              className="flex h-12 w-12 items-center justify-center border-2 border-ink bg-surface shadow-hard-sm hover:bg-surface-dim active:translate-x-0.5 active:translate-y-0.5 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} currentPath={pathname} />
    </>
  );
}
