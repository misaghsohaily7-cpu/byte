"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useCart } from "@/context/cart-context";
import { useFavorites } from "@/context/favorites-context";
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
import { PRIMARY_NAV, adminHref, isNavActive, showAdminLink } from "@/lib/header-nav";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  account?: AccountView | null;
}

const ROW =
  "flex min-h-12 w-full items-center gap-3 border-2 border-ink bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-hard-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

const ICON_SQUARE =
  "inline-flex min-h-11 items-center justify-center gap-2 border-2 border-ink bg-surface px-3 text-ink shadow-hard-sm pressable-sm transition-colors hover:bg-mustard hover:text-ink-on-accent";

const NAV_ICONS: Record<string, ByteIconName> = {
  recipes: "recipes",
  products: "shop",
  articles: "articles",
  club: "club",
  tools: "tools",
};
/**
 * Responsive BYTE navigation drawer. Radix Sheet supplies focus trapping, Escape +
 * outside close, scroll locking and aria-modal.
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
  const { count: favCount } = useFavorites();
  const verticals = getVerticals();
  const [query, setQuery] = useState("");

  const navLabel: Record<string, string> = {
    recipes: t(ui, "recipes"),
    products: t(ui, "products"),
    articles: t(ui, "articles"),
    club: isFa ? clubUi.title_fa : clubUi.title_en,
    tools: t(ui, "tools"),
  };
  const secondary = [
    { key: "home", to: "/", label: t(ui, "home") },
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

  const admin = showAdminLink(account) ? account : null;
  const adminIsCreatorOnly = !!admin?.isCreator && !["admin", "editor", "staff"].includes(admin.role);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        dir={isFa ? "rtl" : "ltr"}
        aria-label={t(ui, "menu_open")}
        className="flex w-[min(25rem,92vw)] max-w-sm flex-col gap-0 border-2 border-ink bg-cream p-0 text-ink shadow-hard"
      >
        {/* brand + account summary */}
        <SheetHeader className="border-b-2 border-ink bg-surface p-4 pe-16 text-start">
          <SheetTitle className="flex items-center gap-2 text-ink">
            <Link href="/" onClick={onClose} aria-label="BYTE home" className="inline-flex items-center gap-2">
              <PixelCrumb decorative size={28} />
              <span className="font-display text-2xl font-bold tracking-tight">
                BYTE<span className="text-brand">.</span>
              </span>
            </Link>
          </SheetTitle>
          {account ? (
            <SheetDescription asChild>
              <div className="mt-3 flex items-center gap-3 border-2 border-ink bg-cream p-3">
                <span className="flex size-10 items-center justify-center border-2 border-ink bg-surface text-ink">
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
              {isFa ? "دستورها، فروشگاه و نوشته‌های بایت" : "Recipes, shop and stories from BYTE"}
            </SheetDescription>
          )}
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* drawer search */}
          <form role="search" onSubmit={submitSearch}>
            <label htmlFor="mobile-site-search" className="sr-only">
              {t(searchUi, "input_aria")}
            </label>
            <div className="flex h-12 items-center gap-2 surface-raised-sm px-3">
              <ByteIcon name="search" className="h-6 w-6" />
              <Input
                id="mobile-site-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                autoComplete="off"
                className="h-auto min-w-0 flex-1 border-0 bg-transparent px-0 py-2 text-sm text-ink shadow-none placeholder:text-ink-soft/70 focus-visible:border-0 focus-visible:ring-0"
              />
            </div>
          </form>

          {/* primary destinations */}
          <nav aria-label={t(ui, "menu_open")} className="space-y-1.5">
            {PRIMARY_NAV.map((item) => {
              const active = isNavActive(item.key, currentPath);
              return (
                <Link
                  key={item.key}
                  href={item.to}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    ROW,
                    active && "translate-x-0.5 translate-y-0.5 bg-mustard shadow-none",
                  )}
                >
                  <ByteIcon name={NAV_ICONS[item.key]} className="h-6 w-6" />
                  {navLabel[item.key]}
                </Link>
              );
            })}
          </nav>

          {/* worlds */}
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
                    className="inline-flex min-h-11 items-center gap-2 surface-raised-sm px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent"
                  >
                    <span aria-hidden className="size-2 border border-current bg-[var(--vertical-primary)]" />
                    {isFa ? vertical.name_fa : vertical.name_en}
                  </Link>
                );
              })}
            </div>
          </section>

          {/* account + secondary */}
          <section className="border-t-2 border-ink/30 pt-4">
            {account ? (
              <div className="overflow-hidden border-2 border-ink">
                {accountDestinations(account).items.map((item) => (
                  <AccountRow
                    key={item.key}
                    item={item}
                    onAction={onClose}
                    className="min-h-12 border-b border-ink/10 px-3 py-2 text-ink hover:bg-mustard last:border-0 hover:text-ink-on-accent"
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void signOut({ redirect: false }).then(() => router.push("/"));
                  }}
                  aria-label={t(auth, "signout_aria")}
                  className="flex min-h-12 w-full items-center gap-3 border-t-2 border-ink/20 px-3 py-2 text-start font-mono text-xs font-bold uppercase tracking-widest text-ink-soft transition-colors hover:bg-mustard hover:text-ink-on-accent"
                >
                  <ByteIcon name="account" className="h-6 w-6" />
                  {isFa ? "خروج از حساب" : "Sign out"}
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={onClose}
                className="flex min-h-12 items-center gap-3 surface-raised-sm px-3 font-mono text-xs font-bold uppercase tracking-widest text-ink transition-colors hover:bg-mustard hover:text-ink-on-accent"
              >
                <ByteIcon name="account" className="h-6 w-6" />
                {t(auth, "signin_short")}
              </Link>
            )}
            <div className="mt-3 grid grid-cols-2 gap-1">
              {secondary.map((item) => (
                <Link
                  key={item.key}
                  href={item.to}
                  onClick={onClose}
                  className="px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft underline-offset-4 transition-colors hover:text-brand hover:underline"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* bottom rail — icon row + EN + admin + theme */}
        <SheetFooter className="flex flex-wrap items-center gap-2 border-t-2 border-ink bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Link href="/favorites" onClick={onClose} aria-label={`${t(favs, "label")} (${favCount})`} className={cn(ICON_SQUARE, "h-11 !w-auto gap-2 px-3")}>
            <span className="relative">
              <ByteIcon name="favorites" className="h-6 w-6 text-brand" />
              {favCount > 0 && (
                <span dir="ltr" className="absolute -end-3 -top-3 min-w-4 border-2 border-ink bg-mustard px-0.5 text-center font-mono text-[9px] font-bold leading-4 text-ink-on-accent">
                  {favCount}
                </span>
              )}
            </span>
            <span className="text-xs font-semibold">{t(favs, "label")}</span>
          </Link>
          <CartLink showLabel className="!h-11 !w-auto !shrink-0 !gap-2 !rounded-none !border-2 !border-ink !bg-surface !px-3 !text-ink !shadow-hard-sm pressable-sm hover:!bg-mustard hover:!text-ink-on-accent hover:[&>svg]:!text-ink-on-accent" />
          <span className="sr-only">{cartCount} {isFa ? "کالا در سبد" : "items in cart"}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className="h-11 min-w-11 rounded-none surface-raised-sm px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink hover:bg-mustard hover:text-ink-on-accent"
          >
            <ByteIcon name="language" className="h-6 w-6" />
            {isFa ? "EN" : "FA"}
            <span className="ms-1">{isFa ? "زبان" : "LANG"}</span>
          </Button>
          {admin && (
            <Link
              href={adminHref(admin)}
              onClick={onClose}
              aria-label={isFa
                ? adminIsCreatorOnly ? "استودیوی سازنده" : "پنل مدیریت"
                : adminIsCreatorOnly ? "Creator studio" : "Admin panel"}
              className="inline-flex min-h-11 items-center gap-2 border-2 border-ink bg-mustard px-3 text-ink-on-accent shadow-hard-sm transition-colors hover:bg-brand-deep hover:text-cream"
            >
              <ByteIcon name="admin" className="h-6 w-6" />
              <span className="text-xs font-semibold">
                {isFa
                  ? adminIsCreatorOnly ? "استودیوی سازنده" : "پنل مدیریت"
                  : adminIsCreatorOnly ? "Creator studio" : "Admin panel"}
              </span>
            </Link>
          )}
          <span className="ms-auto inline-flex items-center gap-2 text-xs font-semibold text-ink-soft">
            <span>{isFa ? "حالت شب" : "Night mode"}</span>
            <ThemeSwitch className="!h-9 !w-12 !rounded-none !border-2 !border-ink" />
          </span>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
