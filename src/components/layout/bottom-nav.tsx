"use client";

/**
 * BYTE BOTTOM NAV — Always-fixed mobile navigation dock + Quick-Hub Sheet (<768px).
 *
 * Keeps primary navigation permanently pinned at the bottom of the viewport
 * (docking only when the virtual keyboard opens) while the header hides on
 * downward scroll. Five compact keys — HOME · RECIPES · TOOLS · SHOP · MORE —
 * give 1-tap access everywhere plus an expandable Quick-Hub Sheet for search,
 * account, cart, favorites, club, log, playlists, worlds, and scroll-to-top.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUp, Crown, Grid2x2, Heart, ListVideo, Newspaper, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useOptionalFavorites } from "@/context/favorites-context";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { localizeDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { Button } from "@/components/ui/button";

const PRIMARY_ITEMS = [
  { key: "home", to: "/", icon: "home" },
  { key: "recipes", to: "/recipes", icon: "recipes" },
  { key: "tools", to: "/tools", icon: "tools" },
  { key: "shop", to: "/shop", icon: "shop" },
] as const satisfies readonly {
  key: string;
  to: string;
  icon: ByteIconName;
}[];

const MORE_PATH_PREFIXES = [
  "/me",
  "/cart",
  "/favorites",
  "/club",
  "/log",
  "/search",
  "/playlists",
  "/worlds",
  "/about",
  "/contact",
];

const QUICK_WORLDS = [
  { slug: "cooking", labelFa: "آشپزی", labelEn: "Cooking" },
  { slug: "bakery", labelFa: "نان", labelEn: "Bakery" },
  { slug: "pastry", labelFa: "شیرینی", labelEn: "Pastry" },
  { slug: "coffee", labelFa: "قهوه", labelEn: "Coffee" },
  { slug: "drinks", labelFa: "نوشیدنی", labelEn: "Drinks" },
  { slug: "health", labelFa: "سلامت", labelEn: "Health" },
] as const;

export function BottomNav() {
  const { t, isFa } = useLanguage();
  const { count: cartCount } = useCart();
  const favorites = useOptionalFavorites();
  const favCount = favorites?.count ?? 0;

  const ui = (UI.header ?? {}) as Record<string, string>;
  const footerUi = (UI.footer ?? {}) as Record<string, string>;
  const clubUi = (UI.club ?? {}) as Record<string, string>;
  const searchUi = (UI.search ?? {}) as Record<string, string>;
  const favUi = (UI.favorites ?? {}) as Record<string, string>;

  const pathname = usePathname();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);

  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setHubOpen(false);
    setKeyboardOpen(false);
  }

  /* Move out of the way ONLY when the virtual keyboard opens on mobile. */
  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    const vv = window.visualViewport;
    let listening = false;

    const onVV = () => {
      if (!vv) return;
      setKeyboardOpen(window.innerHeight - vv.height > 120);
    };

    const attach = () => {
      if (listening) return;
      listening = true;
      vv?.addEventListener("resize", onVV, { passive: true });
    };

    const detach = () => {
      if (!listening) return;
      listening = false;
      vv?.removeEventListener("resize", onVV);
      setKeyboardOpen(false);
    };

    const syncViewport = () => {
      if (mobileQuery.matches) attach();
      else detach();
    };

    syncViewport();
    mobileQuery.addEventListener("change", syncViewport);
    return () => {
      mobileQuery.removeEventListener("change", syncViewport);
      detach();
    };
  }, []);

  useEffect(() => {
    if (!hubOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHubOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hubOpen]);

  const langKey = isFa ? "fa" : "en";
  const moreActive =
    hubOpen ||
    MORE_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  const labelMore = ui[`more_${langKey}`] ?? (isFa ? "بیشتر" : "MORE");
  const labelQuickHub = ui[`quick_hub_${langKey}`] ?? (isFa ? "دسترسی سریع" : "QUICK HUB");
  const labelPlaylists = ui[`playlists_${langKey}`] ?? (isFa ? "مجموعه‌ها" : "PLAYLISTS");
  const labelCart = ui[`cart_${langKey}`] ?? (isFa ? "سبد خرید" : "CART");
  const labelTop = ui[`to_top_short_${langKey}`] ?? (isFa ? "بالا" : "TOP");
  const labelMe = ui[`me_${langKey}`] ?? t(ui, "me") ?? (isFa ? "حساب من" : "ME");
  const labelClub = clubUi[`title_${langKey}`] ?? t(ui, "club") ?? (isFa ? "کلاب" : "CLUB");
  const labelLog = ui[`log_${langKey}`] ?? ui[`articles_${langKey}`] ?? (isFa ? "لاگ" : "LOG");
  const labelFavs = favUi[`label_${langKey}`] ?? favUi.label ?? (isFa ? "علاقه‌مندی‌ها" : "FAVORITES");
  const labelAbout = ui[`about_us_${langKey}`] ?? t(ui, "about_us") ?? (isFa ? "دربارهٔ ما" : "ABOUT");
  const labelContact = ui[`contact_us_${langKey}`] ?? t(ui, "contact_us") ?? (isFa ? "تماس با ما" : "CONTACT");
  const searchPlaceholder =
    searchUi[`placeholder_${langKey}`] ?? (isFa ? "جستجو در دستورها، ابزارها و فروشگاه…" : "Search recipes, tools & shop…");

  const formattedCartCount = localizeDigits(
    cartCount > 99 ? "99+" : String(cartCount),
    langKey,
  );
  const formattedFavCount = localizeDigits(
    favCount > 99 ? "99+" : String(favCount),
    langKey,
  );

  function scrollTop() {
    setHubOpen(false);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <>
      {hubOpen && (
        <div
          aria-hidden="true"
          onClick={() => setHubOpen(false)}
          className="no-print fixed inset-0 z-30 bg-ink/45 backdrop-blur-[1px] md:hidden"
        />
      )}

      {hubOpen && (
        <section
          id="mobile-quick-hub"
          dir={isFa ? "rtl" : "ltr"}
          aria-label={labelQuickHub}
          className="no-print fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-h-[min(70dvh,32rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-base border-2 border-border bg-cream p-3 text-ink shadow-hard-lg md:hidden"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-line pb-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-ink-soft">
              BYTE / {labelQuickHub}
            </span>
            <button
              type="button"
              onClick={() => setHubOpen(false)}
              aria-label={isFa ? "بستن منوی دسترسی سریع" : "Close quick hub"}
              className="inline-flex size-7 items-center justify-center rounded-base border border-border/70 bg-surface text-ink hover:bg-surface-dim"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          {/* Native search jump (keeps BottomNav decoupled from Next Router context) */}
          <form action="/search" method="get" onSubmit={() => setHubOpen(false)} className="mb-3 flex items-center gap-1.5">
            <input
              type="search"
              name="q"
              placeholder={searchPlaceholder}
              aria-label={t(ui, "search")}
              className="h-10 min-w-0 flex-1 rounded-base border-2 border-border bg-surface px-3 text-xs text-ink placeholder:text-ink-soft/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              aria-label={t(ui, "search")}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-mustard text-ink-on-accent shadow-hard-xs"
            >
              <Search className="size-4" aria-hidden />
            </button>
          </form>

          {/* 6 quick tiles */}
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { href: "/me", label: labelMe, icon: UserRound, badge: null },
              { href: "/cart", label: labelCart, icon: ShoppingBag, badge: cartCount > 0 ? formattedCartCount : null },
              { href: "/favorites", label: labelFavs, icon: Heart, badge: favCount > 0 ? formattedFavCount : null },
              { href: "/club", label: labelClub, icon: Crown, badge: null },
              { href: "/log", label: labelLog, icon: Newspaper, badge: null },
              { href: "/playlists", label: labelPlaylists, icon: ListVideo, badge: null },
            ].map((tile) => {
              const Icon = tile.icon;
              const tileActive = pathname === tile.href || pathname.startsWith(`${tile.href}/`);
              return (
                <Link
                  key={tile.href}
                  href={tile.href}
                  onClick={() => setHubOpen(false)}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-base border-2 border-border px-1.5 py-2 text-center font-body text-[11px] font-bold transition-colors",
                    tileActive
                      ? "bg-ink text-cream"
                      : "bg-surface text-ink hover:bg-mustard hover:text-ink-on-accent",
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="line-clamp-1 leading-tight">{tile.label}</span>
                  {tile.badge && (
                    <span className="absolute end-1 top-1 rounded-base border border-border bg-brand-deep px-1 font-mono text-[9px] font-bold leading-tight text-surface">
                      {tile.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          {/* 6 BYTE Worlds strip */}
          <div className="mt-3 border-t border-line pt-2.5">
            <p className="mb-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
              {footerUi[`worlds_${langKey}`] ?? (isFa ? "دنیاهای بایت" : "WORLDS")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_WORLDS.map((w) => (
                <Link
                  key={w.slug}
                  href={`/worlds/${w.slug}`}
                  onClick={() => setHubOpen(false)}
                  className="inline-flex min-h-7 items-center rounded-base border border-border/75 bg-surface px-2 py-0.5 font-body text-[11px] font-semibold text-ink hover:bg-mustard hover:text-ink-on-accent"
                >
                  {isFa ? w.labelFa : w.labelEn}
                </Link>
              ))}
            </div>
          </div>

          {/* Bottom info + 1-tap scroll-to-top */}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2 text-[11px]">
            <div className="flex items-center gap-2">
              <Link
                href="/about"
                onClick={() => setHubOpen(false)}
                className="rounded-base border border-line bg-surface px-2 py-1 font-semibold text-ink-soft hover:text-ink"
              >
                {labelAbout}
              </Link>
              <Link
                href="/contact"
                onClick={() => setHubOpen(false)}
                className="rounded-base border border-line bg-surface px-2 py-1 font-semibold text-ink-soft hover:text-ink"
              >
                {labelContact}
              </Link>
            </div>
            <button
              type="button"
              onClick={scrollTop}
              className="inline-flex min-h-7 items-center gap-1 rounded-base border border-border bg-mustard px-2.5 py-1 font-mono text-[10px] font-bold text-ink-on-accent"
            >
              <ArrowUp className="size-3.5" aria-hidden />
              <span>{labelTop}</span>
            </button>
          </div>
        </section>
      )}

      <nav
        aria-label={t(footerUi, "menu")}
        className={cn(
          "no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface shadow-[0_-4px_16px_rgba(24,24,27,0.08)] transition-transform duration-200 motion-reduce:transition-none md:hidden",
          keyboardOpen ? "translate-y-full" : "translate-y-0",
        )}
      >
        <div className="mx-auto flex w-full max-w-6xl gap-1 px-1.5 pt-1.5 pb-[max(0.35rem,env(safe-area-inset-bottom))]">
          {PRIMARY_ITEMS.map((item) => {
            const active =
              !hubOpen &&
              (item.key === "home" ? pathname === "/" : pathname.startsWith(item.to));
            const showCartBadge = item.key === "shop" && cartCount > 0;
            const badgeText = formattedCartCount;
            const label = t(ui, item.key);
            return (
              <Button
                key={item.key}
                asChild
                size="sm"
                variant="ghost"
                className={cn(
                  "nav-item-active relative flex min-h-14 flex-1 flex-col justify-center gap-1 rounded-base border-transparent px-1 text-[10px] font-bold tracking-wide shadow-none",
                  active
                    ? "bg-brand/10 text-brand-deep hover:bg-brand/15 hover:text-brand-deep"
                    : "text-ink-soft hover:bg-surface-dim hover:text-ink",
                )}
              >
                <Link
                  href={item.to}
                  aria-current={active ? "page" : undefined}
                  aria-label={showCartBadge ? `${label} (${cartCount})` : undefined}
                  onClick={() => setHubOpen(false)}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand"
                    />
                  )}
                  <span className="relative inline-flex items-center justify-center">
                    <ByteIcon name={item.icon} className="h-5 w-5" />
                    {showCartBadge && (
                      <span
                        aria-hidden="true"
                        className="absolute -end-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 font-mono text-[9px] font-bold leading-none text-surface"
                      >
                        {badgeText}
                      </span>
                    )}
                  </span>
                  <span className="leading-none">{label}</span>
                </Link>
              </Button>
            );
          })}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={hubOpen}
            aria-controls="mobile-quick-hub"
            onClick={() => setHubOpen((prev) => !prev)}
            className={cn(
              "relative flex min-h-14 flex-1 flex-col justify-center gap-1 rounded-base border-transparent px-1 text-[10px] font-bold tracking-wide shadow-none",
              moreActive
                ? "bg-brand/10 text-brand-deep hover:bg-brand/15 hover:text-brand-deep"
                : "text-ink-soft hover:bg-surface-dim hover:text-ink",
            )}
          >
            {moreActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand"
              />
            )}
            <span className="relative inline-flex items-center justify-center">
              <Grid2x2 className="h-5 w-5" strokeWidth={1.8} aria-hidden />
              {favCount > 0 && !hubOpen && (
                <span
                  aria-hidden="true"
                  className="absolute -end-1.5 -top-1 size-2 rounded-full bg-brand"
                />
              )}
            </span>
            <span className="leading-none">{labelMore}</span>
          </Button>
        </div>
      </nav>
    </>
  );
}
