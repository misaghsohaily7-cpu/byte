"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { pickField, type Bilingual, type Lang } from "@/data/client";

export type Dir = "rtl" | "ltr";

/* ------------------------------------------------------------------ */
/* Tiny external store around localStorage so the language survives    */
/* reloads without setState-in-effect (hydration-safe, lint-clean).    */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "byte:lang";

let cachedLang: Lang | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): Lang {
  if (cachedLang === null) {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    cachedLang = saved === "en" ? "en" : "fa"; // Persian is the default
  }
  return cachedLang;
}

function getServerSnapshot(): Lang {
  return "fa"; // SSR + hydration render with the product default
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function writeLang(next: Lang): void {
  cachedLang = next;
  window.localStorage.setItem(STORAGE_KEY, next);
  listeners.forEach((notify) => notify());
}

/* ------------------------------------------------------------------ */
/* Context                                                             */
/* ------------------------------------------------------------------ */

interface LanguageContextValue {
  /** Current UI language. Persian ("fa") is the product default. */
  lang: Lang;
  /** Writing direction derived from the language. */
  dir: Dir;
  isFa: boolean;
  setLang: (lang: Lang) => void;
  toggle: () => void;
  /**
   * Bilingual field picker bound to the current language.
   * `t(recipe, "title")` → `recipe.title_fa` or `recipe.title_en`.
   */
  t: (obj: Bilingual, field: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Mirror the language onto <html lang / dir> (an external system) so CSS
  // logical properties (ms/me/ps/pe/start/end) switch automatically.
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "fa" ? "rtl" : "ltr";
  }, [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const dir: Dir = lang === "fa" ? "rtl" : "ltr";
    return {
      lang,
      dir,
      isFa: lang === "fa",
      setLang: writeLang,
      toggle: () => writeLang(lang === "fa" ? "en" : "fa"),
      t: (obj, field) => pickField(obj, field, lang),
    };
  }, [lang]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useOptionalLanguage(): LanguageContextValue | null {
  return useContext(LanguageContext);
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used inside <LanguageProvider>");
  }
  return ctx;
}
