"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LogOut, ShoppingBag, UserRound, Wrench, X } from "lucide-react";
import { signOut } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useCart } from "@/context/cart-context";
import { UI, getVerticals } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { AccountRow } from "@/components/layout/account-menu";
import { accountDestinations, type AccountView } from "@/lib/account-nav";
import { RetroButton } from "@/components/retro/retro-button";
import { loadMotion, prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/* arm-before-paint on the client, silent on the server */
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
  /** N1 — the SAME server-resolved account the header chip renders */
  account?: AccountView | null;
}

/**
 * MOBILE MENU SHEET (R6 STEP C) — the old fullscreen drawer is now a
 * bottom sheet: it SLIDES UP (lazy GSAP; reduced-motion or a failed
 * import keeps it static), the backdrop tap closes it and the body
 * scroll locks while open.
 *
 * IA note: the primary five (HOME · RECIPES · TOOLS · SHOP · ME) live in
 * the bottom nav on phones (<768px) but repeat here as a compact deck,
 * because 768–1023px tablets have neither the bottom nav nor the desktop
 * nav — the sheet is their only menu. The sheet's own list is the
 * REMAINING links: articles, tags, favorites, club, about, contact —
 * plus the world chips, BYTE.ID and the language toggle.
 */
export function MobileDrawer({ open, onClose, currentPath, account }: MobileDrawerProps) {
  const { t, isFa, toggle } = useLanguage();
  const router = useRouter();
  const ui = UI.header as Record<string, string>;
  const footerUi = UI.footer as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const cartUi = UI.cart as Record<string, string>;
  const acct = UI.acct as Record<string, string>;
  const { count: cartCount } = useCart();
  const verticals = getVerticals();

  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // close on Escape + lock body scroll while open + put focus on the close key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  /* GSAP slide-up — the sheet renders VISIBLE by default; it is pushed
     below the screen only when motion is allowed, and only until gsap
     takes over the same transform. A failed/stalled import restores the
     static sheet (progressive enhancement, same contract as MotionRoot). */
  useIsoLayoutEffect(() => {
    if (!open || prefersReducedMotion()) return;
    let cancelled = false;
    const armed = { panel: false };

    const arm = () => {
      if (cancelled || !panelRef.current || !backdropRef.current) return;
      armed.panel = true;
      panelRef.current.style.transform = "translateY(100%)";
      backdropRef.current.style.opacity = "0";
    };
    const disarm = () => {
      if (armed.panel && panelRef.current) panelRef.current.style.transform = "";
      if (armed.panel && backdropRef.current) backdropRef.current.style.opacity = "";
      armed.panel = false;
    };

    arm();
    const safety = window.setTimeout(disarm, 1600); // import stalled → static sheet
    void loadMotion().then((gsap) => {
      window.clearTimeout(safety);
      if (cancelled) return;
      if (!gsap) {
        disarm();
        return;
      }
      disarm(); // gsap owns the transform from here
      gsap.fromTo(
        panelRef.current,
        { yPercent: 100 },
        { yPercent: 0, duration: 0.32, ease: "power3.out" },
      );
      gsap.fromTo(
        backdropRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.2, ease: "power1.out" },
      );
    }).catch(() => disarm());

    return () => {
      cancelled = true;
      window.clearTimeout(safety);
      disarm();
    };
  }, [open]);

  if (!open) return null;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* the bottom-nav five, as a compact deck (tablet coverage) */
  const PRIMARY = [
    { key: "home", to: "/", accent: "bg-brand" },
    { key: "recipes", to: "/recipes", accent: "bg-mustard" },
    { key: "tools", to: "/tools", accent: "bg-leaf" },
    { key: "shop", to: "/shop", accent: "bg-olive" },
    { key: "me", to: "/me", accent: "bg-brand" },
  ] as const;

  /* the remaining links (owner's list for the hamburger drawer) */
  const REMAINING = [
    { key: "articles", to: "/log", accent: "bg-crust" },
    { key: "tags", to: "/tags", accent: "bg-olive" },
    { key: "favorites", to: "/favorites", accent: "bg-brand" },
    { key: "club", to: "/club", accent: "bg-mustard" },
    { key: "about", to: "/about", accent: "bg-crust" },
    { key: "contact", to: "/contact", accent: "bg-leaf" },
  ] as const;

  const labelFor = (key: string) => {
    if (key === "favorites") return t(favs, "label");
    if (key === "about" || key === "contact") return t(footerUi, key);
    return t(ui, key);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(ui, "menu_open")}
      className="fixed inset-0 z-[60]"
    >
      {/* backdrop — tap closes (GSAP fades it in; reduced motion = instant) */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-ink/70"
      />

      {/* the sheet — hard 4px shadow rising from its top edge */}
      <div
        ref={panelRef}
        className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col border-x-2 border-t-2 border-ink bg-cream shadow-[0_-4px_0_0_var(--color-ink)]"
      >
        {/* sheet top bar */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b-2 border-ink px-4 sm:px-6">
          <span dir="ltr" className="font-display text-xl font-bold">
            BYTE<span className="text-brand">.</span>
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t(ui, "menu_close")}
            className="flex h-12 w-12 items-center justify-center border-2 border-ink bg-surface shadow-hard-sm hover:bg-surface-dim active:translate-x-0.5 active:translate-y-0.5"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <nav aria-label={t(ui, "menu_open")} className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* the bottom-nav five — compact deck (tablets need it) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PRIMARY.map((item) => (
              <Link
                key={item.key}
                href={item.to}
                onClick={onClose}
                className="btn-key flex items-center justify-center gap-2 border-2 border-ink bg-surface px-3 py-2 font-mono text-xs font-bold uppercase tracking-widest text-ink hover:bg-surface-dim"
              >
                <span
                  aria-hidden
                  className={cn("inline-block h-2.5 w-2.5 shrink-0 border border-ink", item.accent)}
                />
                {t(ui, item.key)}
              </Link>
            ))}
          </div>

          {/* remaining links */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            {REMAINING.map((item) => (
              <Link
                key={item.key}
                href={item.to}
                onClick={onClose}
                className="group flex min-h-14 items-center justify-between gap-3 border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest text-ink shadow-hard hover-lift"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden
                    className={cn("inline-block h-3 w-3 shrink-0 border border-ink", item.accent)}
                  />
                  <span className="truncate">{labelFor(item.key)}</span>
                </span>
                <Arrow
                  className="h-4 w-4 shrink-0 text-ink-soft transition-colors group-hover:text-brand-deep"
                  aria-hidden
                />
              </Link>
            ))}
          </div>

          {/* worlds — demoted to a secondary chip row (CHANGE 2) */}
          <div className="mt-6 border-2 border-dashed border-line p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(recipesUi, "filter_world")}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {verticals.map((v) => {
                const c = getVerticalColor(v.color);
                return (
                  <Link
                    key={v.id}
                    href={`/recipes?vertical=${v.id}`}
                    onClick={onClose}
                    className="btn-key border-2 border-ink bg-surface px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-ink hover:bg-surface-dim"
                  >
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className={cn("inline-block h-2 w-2 border border-ink", c.bg)} />
                      {isFa ? v.name_fa : v.name_en}
                    </span>
                  </Link>
                );
              })}
            </div>
            <p className="mt-3 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-widest text-ink-soft">
              <Wrench className="h-3 w-3" aria-hidden />
              /recipes?vertical=…
            </p>
          </div>

          {/* P1 — cart row (count badge, hidden at 0) */}
          <Link
            href="/cart"
            onClick={onClose}
            className="mt-4 flex min-h-14 items-center justify-between gap-3 border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest text-ink shadow-hard hover-lift"
          >
            <span className="flex min-w-0 items-center gap-3">
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">
                {isFa ? cartUi.label_fa : cartUi.label_en}
              </span>
            </span>
            {cartCount > 0 ? (
              <span
                dir="ltr"
                className="flex h-5 min-w-5 items-center justify-center border border-ink bg-mustard px-0.5 font-mono text-[10px] font-bold leading-none text-ink"
              >
                {cartCount}
              </span>
            ) : (
              <Arrow className="h-4 w-4 shrink-0" aria-hidden />
            )}
          </Link>

          {/* BYTE.ID — N1 role-aware section (direct links, no nested
              menu) / plain sign-in row when anonymous */}
          {account ? (
            <div className="mt-4">
              <p className="flex items-center justify-between gap-2 border-2 border-ink bg-ink px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-cream">
                <span dir="ltr">{accountDestinations(account).triggerLabel}</span>
                <span dir="ltr" className="truncate font-normal normal-case opacity-70">
                  {account.email}
                </span>
              </p>
              <div className="border-x-2 border-b-2 border-ink">
                {accountDestinations(account).items.map((item) => (
                  <AccountRow
                    key={item.key}
                    item={item}
                    onAction={onClose}
                    className="min-h-14 border-t border-ink/15 bg-surface p-4 text-ink shadow-hard hover:bg-surface-dim"
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    void signOut({ redirect: false }).then(() => router.push("/"));
                  }}
                  aria-label={t(auth, "signout_aria")}
                  className="flex min-h-14 w-full items-center gap-3 border-t border-ink/15 bg-surface p-4 text-start text-ink shadow-hard hover:bg-surface-dim"
                >
                  <LogOut className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span dir="rtl" className="block truncate text-sm font-bold leading-5 text-brand-deep">
                      {acct.signout_fa ?? t(auth, "signout")}
                    </span>
                    <span
                      dir="ltr"
                      className="block truncate font-mono text-[9px] font-bold uppercase tracking-widest text-brand-deep/60"
                    >
                      {acct.signout_en ?? "SIGN OUT"}
                    </span>
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <Link
              href="/login"
              onClick={onClose}
              className="mt-4 flex min-h-14 items-center justify-between gap-3 border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest shadow-hard hover-lift"
            >
              <span className="flex min-w-0 items-center gap-3">
                <UserRound className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{t(auth, "signin_short")}</span>
              </span>
              <Arrow className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
          )}
        </nav>

        {/* sheet footer: language toggle */}
        <div className="shrink-0 border-t-2 border-ink p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <RetroButton
            tone="mustard"
            onClick={toggle}
            aria-label={t(ui, "switch_lang")}
            className="w-full font-mono text-sm"
          >
            {isFa ? ui.toggle_to_en : ui.toggle_to_fa}
            <span aria-hidden className="ms-2 opacity-60">· {currentPath}</span>
          </RetroButton>
        </div>
      </div>
    </div>
  );
}
