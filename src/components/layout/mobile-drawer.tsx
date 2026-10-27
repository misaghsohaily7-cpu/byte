"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, useContent } from "@/data/client";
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
import { PRIMARY_NAV, adminHref, getHeaderSubmenuItems, isNavActive, showAdminLink, type HeaderSubmenuItem } from "@/lib/header-nav";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  account?: AccountView | null;
}

const ROW =
  "flex min-h-12 w-full items-center gap-3 border-2 border-ink bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-hard-sm transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

const NAV_ICONS: Record<string, ByteIconName> = {
  recipes: "recipes",
  products: "shop",
  articles: "articles",
  club: "club",
  tools: "tools",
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
/**
 * Responsive BYTE navigation drawer. Radix Sheet supplies focus trapping, Escape +
 * outside close, scroll locking and aria-modal.
 */
export function MobileDrawer({ open, onClose, currentPath, account }: MobileDrawerProps) {
  const { getVerticals } = useContent();
  const { t, isFa, toggle } = useLanguage();
  const router = useRouter();
  const ui = UI.header as Record<string, string>;
  const footerUi = UI.footer as Record<string, string>;
  const searchUi = UI.search as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const clubUi = UI.club as Record<string, string>;
  const { count: favCount } = useFavorites();
  const verticals = getVerticals();
  const [query, setQuery] = useState("");
  const [expandedNav, setExpandedNav] = useState<string | null>(null);

  const navLabel: Record<string, string> = {
    recipes: t(ui, "recipes"),
    products: t(ui, "products"),
    articles: t(ui, "articles"),
    club: isFa ? clubUi.title_fa : clubUi.title_en,
    tools: t(ui, "tools"),
  };
  const informationalNav: { key: string; to: string; label: string; icon: ByteIconName }[] = [
    { key: "about", to: "/about", label: t(footerUi, "about"), icon: "about" },
    { key: "contact", to: "/contact", label: t(footerUi, "contact"), icon: "contact" },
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
              <ByteBrandLogo />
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
              const expanded = expandedNav === item.key;
              const submenuId = `mobile-nav-${item.key}`;
              const entries = getHeaderSubmenuItems(item.key, isFa, verticals);
              return (
                <div key={item.key}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={submenuId}
                    onClick={() => setExpandedNav(expanded ? null : item.key)}
                    className={cn(
                      ROW,
                      "justify-between text-start",
                      active && "translate-x-0.5 translate-y-0.5 bg-mustard shadow-none",
                    )}
                  >
                    <span className="inline-flex min-w-0 items-center gap-3">
                      <ByteIcon name={NAV_ICONS[item.key]} className="h-6 w-6" />
                      <span className="truncate">{navLabel[item.key]}</span>
                    </span>
                    <ByteIcon name="down" className={cn("size-4 transition-transform duration-200", expanded && "rotate-180")} />
                  </button>
                  {expanded && (
                    <div id={submenuId} dir={isFa ? "rtl" : "ltr"} className="ms-4 flex flex-wrap items-start gap-1.5 border-s-2 border-ink/30 py-2 ps-2">
                      {entries.map((entry) => {
                        if (entry.kind === "heading") {
                          return <p key={entry.key} className="w-full basis-full border-t border-line px-2 pb-0.5 pt-3 font-mono text-[9px] font-bold uppercase tracking-widest text-brand-deep first:border-t-0">{entry.label}</p>;
                        }
                        const ToolIcon = entry.calculatorIcon ? CALCULATOR_ICONS[entry.calculatorIcon] : null;
                        const content = (
                          <>
                            {entry.verticalColor ? (
                              <span aria-hidden data-vertical={entry.verticalColor} className="size-2 shrink-0 border border-ink bg-[var(--vertical-primary)]" />
                            ) : ToolIcon ? (
                              <ToolIcon aria-hidden className="size-4 shrink-0" />
                            ) : entry.icon ? (
                              <ByteIcon name={SUBMENU_ICONS[entry.icon]} className="size-4 shrink-0" />
                            ) : null}
                            <span className="min-w-0 flex-1 text-start">{entry.label}</span>
                            {entry.status && <span className="shrink-0 border border-ink/30 px-1.5 py-0.5 font-mono text-[9px] uppercase text-ink-soft">{entry.status}</span>}
                          </>
                        );

                        return entry.href ? (
                          <Link
                            key={entry.key}
                            href={entry.href}
                            onClick={onClose}
                            aria-current={currentPath === entry.href ? "page" : undefined}
                            className="inline-flex min-h-10 min-w-0 flex-[1_1_46%] items-center gap-2 border-2 border-ink bg-cream px-2 py-2 text-xs font-semibold text-ink shadow-hard-xs transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:text-sm"
                          >
                            {content}
                          </Link>
                        ) : (
                          <span key={entry.key} aria-disabled="true" className="inline-flex min-h-10 min-w-0 flex-[1_1_46%] items-center gap-2 border-2 border-ink/30 bg-cream/60 px-2 py-2 text-xs font-semibold text-ink-soft sm:text-sm">
                            {content}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {informationalNav.map((item) => {
              const active = currentPath === item.to;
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
                  <ByteIcon name={item.icon} className="h-6 w-6" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* account + secondary */}
          <section className="border-t-2 border-ink/30 pt-4">
            <div className="mb-3 grid grid-cols-2 gap-2">
              <Link
                href="/favorites"
                onClick={onClose}
                aria-label={`${t(favs, "label")} (${favCount})`}
                className="flex min-h-11 items-center justify-center gap-2 border-2 border-ink bg-surface px-2 text-ink shadow-hard-sm pressable-sm transition-colors hover:bg-mustard hover:text-ink-on-accent"
              >
                <ByteIcon name="favorites" className="size-5 text-brand" />
                <span className="text-xs font-semibold">{t(favs, "label")}</span>
                {favCount > 0 && <span dir="ltr" className="border border-ink/30 px-1 font-mono text-[10px]">{favCount}</span>}
              </Link>
              <CartLink showLabel className="!h-11 !min-h-11 !w-full !shrink-0 !justify-center !gap-2 !rounded-none !border-2 !border-ink !bg-surface !px-2 !text-ink !shadow-hard-sm pressable-sm hover:!bg-mustard hover:!text-ink-on-accent hover:[&>svg]:!text-ink-on-accent" />
            </div>
            {account ? (
              <div className="overflow-hidden border-2 border-ink">
                {accountDestinations(account).items.filter((item) => item.key !== "favorites").map((item) => (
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
          </section>
        </div>

        {/* bottom rail — language, admin and theme */}
        <SheetFooter className="grid w-full grid-cols-2 items-center gap-2 border-t-2 border-ink bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className={cn("h-11 min-w-11 w-full justify-center rounded-none surface-raised-sm px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink hover:bg-mustard hover:text-ink-on-accent", !admin && "col-span-2")}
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
              className="inline-flex h-11 min-h-11 w-full items-center justify-center gap-2 border-2 border-ink bg-mustard px-3 text-ink-on-accent shadow-hard-sm transition-colors hover:bg-brand-deep hover:text-cream"
            >
              <ByteIcon name="admin" className="h-6 w-6" />
              <span className="text-xs font-semibold">
                {isFa
                  ? adminIsCreatorOnly ? "استودیوی سازنده" : "پنل مدیریت"
                  : adminIsCreatorOnly ? "Creator studio" : "Admin panel"}
              </span>
            </Link>
          )}
          <span className="col-span-2 inline-flex w-full items-center justify-between border-2 border-ink px-3 py-2 text-xs font-semibold text-ink-soft">
            <span>{isFa ? "حالت شب" : "Night mode"}</span>
            <ThemeSwitch className="!h-9 !w-12 !rounded-none !border-2 !border-ink" />
          </span>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
