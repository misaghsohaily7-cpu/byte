"use client";

import { memo, useMemo, useState } from "react";
import Link from "next/link";
import { ListVideo } from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, useContent } from "@/data/client";
import { AccountRow } from "@/components/layout/account-menu";
import { accountDestinations, type AccountView } from "@/lib/account-nav";
import { CartLink } from "@/components/layout/cart-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
export const MobileDrawer = memo(function MobileDrawer({ open, onClose, currentPath, account }: MobileDrawerProps) {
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
  const submenuByKey = useMemo(() => {
    const map = {} as Record<(typeof PRIMARY_NAV)[number]["key"], HeaderSubmenuItem[]>;
    for (const item of PRIMARY_NAV) {
      map[item.key] = getHeaderSubmenuItems(item.key, isFa, verticals);
    }
    return map;
  }, [isFa, verticals]);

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
        side="end"
        dir={isFa ? "rtl" : "ltr"}
        aria-label={t(ui, "menu_open")}
        className="flex w-[min(25rem,92vw)] max-w-sm flex-col gap-0 rounded-base border-2 border-ink bg-cream p-0 text-ink shadow-hard"
      >
        {/* brand + account summary */}
        <SheetHeader className="border-b-2 border-border bg-surface p-4 pe-16 text-start">
          <SheetTitle className="flex items-center gap-2 text-ink">
            <Link href="/" onClick={onClose} aria-label={isFa ? "صفحهٔ اصلی بایت" : "BYTE home"} className="inline-flex items-center gap-2">
              <ByteBrandLogo />
              <span className="sr-only">{isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}</span>
            </Link>
          </SheetTitle>
          {account ? (
            <SheetDescription asChild>
              <div className="mt-3 flex items-center gap-3 rounded-base border-2 border-border bg-cream p-3">
                <span className="flex size-10 items-center justify-center rounded-base border-2 border-border bg-secondary-background text-foreground">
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
            <div className="flex items-center gap-2">
              <Input
                id="mobile-site-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={isFa ? searchUi.placeholder_fa : searchUi.placeholder_en}
                autoComplete="off"
                className="h-12 min-w-0 flex-1 bg-surface px-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft/70"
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
            </div>
          </form>

          {/* primary destinations */}
          <nav aria-label={t(ui, "menu_open")} className="space-y-2">
            <Accordion type="single" collapsible variant="surface" className="space-y-1.5">
              {PRIMARY_NAV.filter((item) => item.key !== "club").map((item) => {
                const active = isNavActive(item.key, currentPath);
                const entries = submenuByKey[item.key];
                return (
                  <AccordionItem key={item.key} value={item.key}>
                    <AccordionTrigger
                      className={cn(
                        "min-h-12 px-3 py-2 text-sm font-semibold",
                        active && "bg-mustard shadow-none text-ink-on-accent hover:bg-mustard",
                      )}
                    >
                      <span className="inline-flex min-w-0 items-center gap-3">
                        <ByteIcon name={NAV_ICONS[item.key]} className="h-6 w-6" />
                        <span className="truncate">{navLabel[item.key]}</span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="p-2.5">
                      <div dir={isFa ? "rtl" : "ltr"} className="flex flex-wrap items-start gap-1.5">
                        {entries.map((entry) => {
                          if (entry.kind === "heading") {
                            return (
                              <p
                                key={entry.key}
                                className={cn(
                                  "w-full basis-full border-t border-line px-2 pb-0.5 pt-3 text-brand-deep first:border-t-0",
                                  isFa ? "font-body text-xs font-bold" : "font-mono text-[10px] font-bold uppercase tracking-widest",
                                )}
                              >
                                {entry.label}
                              </p>
                            );
                          }
                          const ToolIcon = entry.calculatorIcon ? CALCULATOR_ICONS[entry.calculatorIcon] : null;
                          const content = (
                            <>
                              {entry.verticalColor ? (
                                <span aria-hidden data-vertical={entry.verticalColor} className="size-2 shrink-0 rounded-[2px] border border-border bg-[var(--vertical-primary)]" />
                              ) : ToolIcon ? (
                                <ToolIcon aria-hidden className="size-4 shrink-0" />
                              ) : entry.icon ? (
                                <ByteIcon name={SUBMENU_ICONS[entry.icon]} className="size-4 shrink-0" />
                              ) : null}
                              <span className="min-w-0 flex-1 text-start">{entry.label}</span>
                              {entry.status && <Badge variant="outline" size="xs" className="shrink-0 font-bold text-ink-soft">{entry.status}</Badge>}
                            </>
                          );

                          return entry.href ? (
                            <Button
                              key={entry.key}
                              asChild
                              variant={currentPath === entry.href ? "mustard" : "outline"}
                              size="sm"
                              className={cn(
                                "min-h-11 min-w-0 flex-[1_1_46%] justify-start gap-2 px-2 py-2 font-body text-xs font-semibold normal-case tracking-normal sm:text-sm",
                                currentPath === entry.href ? "shadow-none" : "bg-cream",
                              )}
                            >
                              <Link
                                href={entry.href}
                                onClick={onClose}
                                aria-current={currentPath === entry.href ? "page" : undefined}
                              >
                                {content}
                              </Link>
                            </Button>
                          ) : (
                            <span key={entry.key} aria-disabled="true" className="inline-flex min-h-10 min-w-0 flex-[1_1_46%] items-center gap-2 rounded-base border-2 border-line bg-cream/60 px-2 py-2 text-xs font-semibold text-ink-soft sm:text-sm">
                              {content}
                            </span>
                          );
                        })}
                        {item.key === "recipes" && (
                          <Button
                            asChild
                            variant={currentPath === "/playlists" ? "mustard" : "outline"}
                            size="sm"
                            className={cn(
                              "min-h-11 min-w-0 flex-[1_1_100%] justify-start gap-2 px-2.5 py-2 font-body text-xs font-semibold normal-case tracking-normal sm:text-sm",
                              currentPath === "/playlists" ? "shadow-none" : "bg-cream",
                            )}
                          >
                            <Link
                              href="/playlists"
                              onClick={onClose}
                              aria-current={currentPath === "/playlists" ? "page" : undefined}
                            >
                              <ListVideo className="size-4 shrink-0 text-brand-deep" aria-hidden />
                              <span>{isFa ? "مجموعه‌های منتخب دستورها" : "Curated collections"}</span>
                            </Link>
                          </Button>
                        )}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
            <Button
              asChild
              variant={isNavActive("club", currentPath) ? "mustard" : "outline"}
              className={cn(
                "min-h-12 w-full justify-start gap-3 px-3 py-2 font-body text-sm font-semibold normal-case tracking-normal",
                isNavActive("club", currentPath) && "shadow-none",
              )}
            >
              <Link
                href="/club"
                onClick={onClose}
                aria-current={isNavActive("club", currentPath) ? "page" : undefined}
              >
                <ByteIcon name={NAV_ICONS.club} className="h-6 w-6" />
                {navLabel.club}
              </Link>
            </Button>
            {informationalNav.map((item) => {
              const active = currentPath === item.to;
              return (
                <Button
                  key={item.key}
                  asChild
                  variant={active ? "mustard" : "outline"}
                  className="min-h-12 w-full justify-start gap-3 px-3 py-2 font-body text-sm font-semibold normal-case tracking-normal"
                >
                  <Link
                    href={item.to}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                  >
                    <ByteIcon name={item.icon} className="h-6 w-6" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </nav>

          {/* account + secondary */}
          <section className="border-t-2 border-border/40 pt-4">
            <div className="mb-3 grid grid-cols-2 gap-2">
              <Button
                asChild
                variant="outline"
                className="min-h-11 justify-center gap-2 px-2 font-body text-xs font-semibold normal-case tracking-normal hover:bg-mustard hover:text-ink-on-accent"
              >
                <Link
                  href="/favorites"
                  onClick={onClose}
                  aria-label={`${t(favs, "label")} (${favCount})`}
                >
                  <ByteIcon name="favorites" className="size-5 text-brand" />
                  <span>{t(favs, "label")}</span>
                  {favCount > 0 && <span dir="ltr" className="rounded-base border border-border/50 px-1 font-mono text-[10px]">{favCount}</span>}
                </Link>
              </Button>
              <CartLink showLabel className="pressable-sm flex h-11 min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-base border-2 border-border bg-secondary-background px-2 text-foreground hover:bg-mustard hover:text-ink-on-accent hover:[&>svg]:text-ink-on-accent" />
            </div>
            {account ? (
              <div className="overflow-hidden rounded-base border-2 border-border bg-secondary-background">
                {accountDestinations(account).items.filter((item) => item.key !== "favorites").map((item) => (
                  <AccountRow
                    key={item.key}
                    item={item}
                    onAction={onClose}
                    className="min-h-12 border-b border-ink/10 px-3 py-2 text-ink hover:bg-mustard last:border-0 hover:text-ink-on-accent"
                  />
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onClose();
                    void signOut({ redirect: false }).then(() => router.push("/"));
                  }}
                  aria-label={t(auth, "signout_aria")}
                  className="min-h-12 w-full justify-start gap-3 rounded-none border-0 border-t-2 border-border/40 px-3 py-2 text-start text-xs font-bold text-ink-soft shadow-none hover:bg-mustard hover:text-ink-on-accent"
                >
                  <ByteIcon name="account" className="h-6 w-6" />
                  {isFa ? "خروج از حساب" : "Sign out"}
                </Button>
              </div>
            ) : (
              <Button
                asChild
                variant="outline"
                className="min-h-12 w-full justify-start gap-3 px-3 font-mono text-xs font-bold uppercase tracking-widest"
              >
                <Link href="/login" onClick={onClose}>
                  <ByteIcon name="account" className="h-6 w-6" />
                  {t(auth, "signin_short")}
                </Link>
              </Button>
            )}
          </section>
        </div>

        {/* bottom rail — language, admin and theme */}
        <SheetFooter className="grid w-full grid-cols-2 items-center gap-2 border-t-2 border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className={cn("h-11 min-w-11 w-full justify-center px-3 font-mono text-[10px] font-bold uppercase tracking-widest", !admin && "col-span-2")}
          >
            <ByteIcon name="language" className="h-6 w-6" />
            {isFa ? "EN" : "FA"}
            <span className="ms-1">{isFa ? "زبان" : "LANG"}</span>
          </Button>
          {admin && (
            <Button
              asChild
              variant="mustard"
              size="sm"
              className="h-11 min-h-11 w-full justify-center gap-2 px-3 hover:bg-brand-deep hover:text-surface"
            >
              <Link
                href={adminHref(admin)}
                onClick={onClose}
                aria-label={isFa
                  ? adminIsCreatorOnly ? "استودیوی سازنده" : "پنل مدیریت"
                  : adminIsCreatorOnly ? "Creator studio" : "Admin panel"}
              >
                <ByteIcon name="admin" className="h-6 w-6" />
                <span className="text-xs font-semibold">
                  {isFa
                    ? adminIsCreatorOnly ? "استودیوی سازنده" : "پنل مدیریت"
                    : adminIsCreatorOnly ? "Creator studio" : "Admin panel"}
                </span>
              </Link>
            </Button>
          )}
          <label className="col-span-2 flex w-full cursor-pointer items-center justify-between rounded-base border-2 border-border bg-secondary-background px-3 py-2 text-xs font-semibold text-ink-soft transition-colors hover:bg-surface-dim">
            <span>{isFa ? "حالت شب" : "Night mode"}</span>
            <ThemeSwitch className="!h-9 !min-h-9 !w-12 !border-2 !border-border" />
          </label>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
});
