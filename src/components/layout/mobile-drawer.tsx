"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Search, UserRound } from "lucide-react";
import { signOut } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useCart } from "@/context/cart-context";
import { UI, getVerticals } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { AccountRow } from "@/components/layout/account-menu";
import { accountDestinations, type AccountView } from "@/lib/account-nav";
import { CartLink } from "@/components/layout/cart-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  /** N1 — the SAME server-resolved account the header chip renders */
  account?: AccountView | null;
}

/**
 * Responsive navigation sheet (Rail F6). Radix Dialog/Sheet supplies
 * focus trapping, Escape/outside close, scroll locking and focus return;
 * the mobile header and drawer share the same resolved account, language,
 * cart and per-vertical token system. Physical drawer edge stays right;
 * content direction follows FA/EN.
 */
export function MobileDrawer({ open, onClose, currentPath, account }: MobileDrawerProps) {
  const { t, isFa, toggle } = useLanguage();
  const router = useRouter();
  const ui = UI.header as Record<string, string>;
  const footerUi = UI.footer as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const searchUi = UI.search as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const clubUi = UI.club as Record<string, string>;
  const { count: cartCount } = useCart();
  const verticals = getVerticals();
  const [query, setQuery] = useState("");

  const primary = [
    { key: "recipes", to: "/recipes", label: t(ui, "recipes") },
    { key: "products", to: "/shop", label: t(ui, "products") },
    { key: "articles", to: "/log", label: t(ui, "articles") },
    { key: "club", to: "/club", label: isFa ? clubUi.title_fa : clubUi.title_en },
    { key: "tools", to: "/tools", label: t(ui, "tools") },
  ];
  const secondary = [
    { key: "home", to: "/", label: t(ui, "home") },
    { key: "favorites", to: "/favorites", label: t(favs, "label") },
    { key: "about", to: "/about", label: t(footerUi, "about") },
    { key: "contact", to: "/contact", label: t(footerUi, "contact") },
  ];

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
    setQuery("");
    onClose();
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        dir={isFa ? "rtl" : "ltr"}
        aria-label={t(ui, "menu_open")}
        className="flex w-[min(25rem,92vw)] max-w-sm flex-col gap-0 border-2 border-ink bg-cream p-0 text-ink shadow-hard"
      >
        {/* Profile / brand summary */}
        <SheetHeader className="border-b-2 border-ink p-4 pe-16 text-start">
          <SheetTitle className="flex items-center justify-between gap-3 text-ink">
            <Link href="/" onClick={onClose} aria-label="BYTE home" className="inline-flex items-center">
              <span className="font-display text-2xl font-bold tracking-tight">BYTE<span className="text-brand">.</span></span>
            </Link>
          </SheetTitle>
          {account ? (
            <SheetDescription asChild>
              <div className="mt-2 border-2 border-ink bg-surface p-3 text-ink shadow-hard-sm">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center border-2 border-ink bg-[var(--vertical-muted)] text-[var(--vertical-primary)]">
                    <UserRound size={19} aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{accountDestinations(account).triggerLabel}</span>
                    <span dir="ltr" className="block truncate text-xs text-ink-soft">{account.email}</span>
                  </span>
                </div>
              </div>
            </SheetDescription>
          ) : (
            <SheetDescription className="mt-1 text-ink-soft">
              {isFa ? "دستورها، فروشگاه و نوشته‌های بایت" : "Recipes, shop and stories from BYTE"}
            </SheetDescription>
          )}
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-5">
          {/* Full-width drawer search */}
          <form role="search" onSubmit={submitSearch}>
            <label htmlFor="mobile-site-search" className="sr-only">{t(searchUi, "input_aria")}</label>
            <div className="flex h-12 items-center gap-2 border-2 border-ink bg-surface px-3 shadow-hard-sm transition-colors focus-within:border-[var(--vertical-primary)] focus-within:ring-2 focus-within:ring-[var(--vertical-accent)]/40">
              <Search size={18} className="shrink-0 text-ink-soft" aria-hidden />
              <Input
                id="mobile-site-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                autoComplete="off"
                className="h-auto min-w-0 border-0 bg-transparent px-0 py-2 text-sm shadow-none focus-visible:border-0 focus-visible:ring-0"
              />
              <Button type="submit" variant="ghost" size="sm" className="h-9 shrink-0 rounded-none border border-ink px-2 font-mono text-[10px] font-bold uppercase text-[var(--vertical-primary)] shadow-hard-sm hover:bg-[var(--vertical-muted)]">
                {isFa ? "بگرد" : "Go"}
              </Button>
            </div>
          </form>

          {/* Primary destinations */}
          <nav aria-label={t(ui, "menu_open")} className="space-y-2">
            <p className="mb-2 px-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {isFa ? "کاوش" : "Explore"}
            </p>
            {primary.map((item) => {
              const active = item.key === "recipes"
                ? currentPath.startsWith("/recipes")
                : item.key === "articles"
                  ? currentPath.startsWith("/log") || currentPath.startsWith("/tags")
                  : currentPath.startsWith(item.to);
              return (
                <Link
                  key={item.key}
                  href={item.to}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "btn-key flex min-h-12 items-center justify-between border-2 border-ink px-4 py-3 font-mono text-xs font-bold uppercase tracking-widest shadow-hard-sm transition-colors",
                    active
                      ? "bg-[var(--vertical-muted)] text-[var(--vertical-primary)]"
                      : "bg-surface text-ink hover:bg-surface-dim",
                  )}
                >
                  {item.label}
                  <span className="text-xs text-ink-soft" aria-hidden>→</span>
                </Link>
              );
            })}
          </nav>

          {/* Vertical filter chips — generous tap targets */}
          <section aria-labelledby="mobile-world-heading">
            <h2 id="mobile-world-heading" className="mb-2 px-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(recipesUi, "filter_world")}
            </h2>
            <div className="flex flex-wrap gap-2">
              {verticals.map((vertical) => {
                const color = getVerticalColor(vertical.color);
                return (
                  <Link
                    key={vertical.id}
                    href={`/recipes?vertical=${encodeURIComponent(vertical.id)}`}
                    onClick={onClose}
                    {...color.data}
                    className={cn(
                      "btn-key inline-flex min-h-11 items-center gap-2 border-2 border-ink px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-widest shadow-hard-sm transition-colors",
                      "bg-[var(--vertical-muted)] text-[var(--vertical-text)] hover:border-[var(--vertical-primary)]",
                    )}
                  >
                    <span aria-hidden className="size-2 border border-current bg-[var(--vertical-primary)]" />
                    {isFa ? vertical.name_fa : vertical.name_en}
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Account destinations */}
          <section className="border-t-2 border-ink pt-4">
            {account ? (
              <div className="overflow-hidden border-2 border-ink bg-surface shadow-hard-sm">
                {accountDestinations(account).items.map((item) => (
                  <AccountRow key={item.key} item={item} onAction={onClose} className="min-h-12 border-b border-ink/5 px-3 py-2 hover:bg-surface-dim last:border-0" />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void signOut({ redirect: false }).then(() => router.push("/"));
                  }}
                  aria-label={t(auth, "signout_aria")}
                  className="flex min-h-12 w-full items-center gap-3 border-t-2 border-ink px-3 py-2 text-start font-mono text-xs font-bold uppercase tracking-widest text-ink-soft transition-colors hover:bg-surface-dim hover:text-ink"
                >
                  <LogOut size={17} aria-hidden />
                  {isFa ? "خروج از حساب" : "Sign out"}
                </button>
              </div>
            ) : (
              <Link href="/login" onClick={onClose} className="btn-key flex min-h-12 items-center gap-3 border-2 border-ink bg-surface px-3 font-mono text-xs font-bold uppercase tracking-widest text-ink shadow-hard-sm transition-colors hover:bg-surface-dim">
                <UserRound size={18} aria-hidden />
                {t(auth, "signin_short")}
              </Link>
            )}
              <div className="mt-3 grid grid-cols-2 gap-1">
              {secondary.map((item) => (
                <Link key={item.key} href={item.to} onClick={onClose} className="px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft underline-offset-4 transition-colors hover:text-[var(--vertical-primary)] hover:underline">
                  {item.label}
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* Bottom rail: cart, language and theme */}
        <SheetFooter className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-t-2 border-ink bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <CartLink className="!h-12 !w-full !justify-start !rounded-none !border-2 !border-ink !bg-surface !px-3 !shadow-hard-sm" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className="h-12 rounded-none border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink shadow-hard-sm hover:bg-surface-dim"
          >
            {isFa ? ui.toggle_to_en : ui.toggle_to_fa}
          </Button>
          <ThemeSwitch className="!h-12 !w-[4rem] !rounded-none !border-2 !border-ink" />
          <span className="sr-only">{cartCount} {isFa ? "کالا در سبد" : "items in cart"}</span>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
