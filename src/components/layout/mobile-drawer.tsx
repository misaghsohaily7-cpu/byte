"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Heart, Search, UserRound, Wrench, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { UI, getVerticals } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { RetroButton } from "@/components/retro/retro-button";
import { cn } from "@/lib/utils";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPath: string;
}

/**
 * Fullscreen mobile drawer (CHANGE 2): 5 primary section rows
 * (HOME · RECIPES · ARTICLES · PRODUCTS · TOOLS), verticals demoted to a
 * secondary chip row → /recipes?vertical=, then SEARCH / FAVORITES rows
 * and the language toggle.
 */
export function MobileDrawer({ open, onClose, currentPath }: MobileDrawerProps) {
  const { t, isFa, toggle } = useLanguage();
  const ui = UI.header as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const auth = UI.auth as Record<string, string>;
  const { data: session, status } = useSession();
  const user = session?.user ?? null;
  const verticals = getVerticals();

  // close on Escape + lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* 5 primary rows — each with its own accent square (terminal menu) */
  const PRIMARY = [
    { key: "home", to: "/", accent: "bg-brand" },
    { key: "recipes", to: "/recipes", accent: "bg-mustard" },
    { key: "articles", to: "/log", accent: "bg-crust" },
    { key: "products", to: "/shop", accent: "bg-olive" },
    { key: "tools", to: "/tools", accent: "bg-leaf" },
  ] as const;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(ui, "menu_open")}
      className="fixed inset-0 z-[60] flex animate-in fade-in flex-col bg-cream duration-200"
    >
      {/* drawer top bar */}
      <div className="flex h-16 items-center justify-between border-b-2 border-ink px-4 sm:px-6">
        <span dir="ltr" className="font-display text-xl font-bold">
          BYTE<span className="text-brand">.</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(ui, "menu_close")}
          className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-surface shadow-hard-sm hover:bg-surface-dim active:translate-x-0.5 active:translate-y-0.5"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <nav aria-label={t(ui, "menu_open")} className="flex-1 overflow-y-auto p-4 sm:p-6">
        {/* 5 primary section rows */}
        <div className="grid gap-3">
          {PRIMARY.map((item) => (
            <Link
              key={item.key}
              href={item.to}
              onClick={onClose}
              className="group flex min-h-14 items-center justify-between gap-3 border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest shadow-hard hover-lift"
            >
              <span className="flex items-center gap-3">
                <span aria-hidden className={cn("inline-block h-3 w-3 border border-ink", item.accent)} />
                {t(ui, item.key)}
              </span>
              <Arrow
                className="h-4 w-4 text-ink-soft transition-colors group-hover:text-brand-deep"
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

        {/* secondary rows */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link
            href="/search"
            onClick={onClose}
            className="flex min-h-16 items-center justify-between border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest shadow-hard hover-lift"
          >
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4" aria-hidden />
              {t(ui, "search")}
            </span>
            <Arrow className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            href="/favorites"
            onClick={onClose}
            className="flex min-h-16 items-center justify-between border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest shadow-hard hover-lift"
          >
            <span className="flex items-center gap-2">
              <Heart className="h-4 w-4" aria-hidden />
              {t(favs, "label")}
            </span>
            <Arrow className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {/* BYTE.ID — auth row (CHANGE 5 / C5-1) */}
        {status !== "loading" && (
          <Link
            href={user ? "/me" : "/login"}
            onClick={onClose}
            className="mt-3 flex min-h-14 items-center justify-between gap-3 border-2 border-ink bg-surface p-4 font-mono text-sm font-bold uppercase tracking-widest shadow-hard hover-lift"
          >
            <span className="flex min-w-0 items-center gap-3">
              {user ? (
                <span
                  aria-hidden
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-ink bg-mustard font-mono text-[10px] font-bold text-ink"
                >
                  {(user.name?.[0] ?? user.email?.[0] ?? "?").toUpperCase()}
                </span>
              ) : (
                <UserRound className="h-4 w-4 shrink-0" aria-hidden />
              )}
              <span className="truncate">
                {user ? user.name || t(auth, "account") : t(auth, "signin_short")}
              </span>
            </span>
            <Arrow className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        )}
      </nav>

      {/* drawer footer: lang toggle */}
      <div className="border-t-2 border-ink p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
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
  );
}
