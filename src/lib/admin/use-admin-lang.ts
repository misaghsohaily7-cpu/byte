"use client";

import { useOptionalLanguage } from "@/context/language-context";
import { toPersianDigits } from "@/lib/design/numbers";

export interface AdminLangHelpers {
  lang: "fa" | "en";
  dir: "rtl" | "ltr";
  isFa: boolean;
  toggle: () => void;
  setLang: (lang: "fa" | "en") => void;
  text: (fa: string, en: string) => string;
  num: (value: string | number) => string;
}

const FALLBACK_LANG: AdminLangHelpers = {
  lang: "en",
  dir: "ltr",
  isFa: false,
  toggle: () => {},
  setLang: () => {},
  text: (_fa, en) => en,
  num: (value) => String(value),
};

/**
 * Bilingual helper for Admin / Creator / Partner panel components.
 * Falls back cleanly to English when mounted outside <LanguageProvider>
 * (e.g. standalone component unit tests).
 */
export function useAdminLang(): AdminLangHelpers {
  const ctx = useOptionalLanguage();
  if (!ctx) return FALLBACK_LANG;
  return {
    lang: ctx.lang,
    dir: ctx.dir,
    isFa: ctx.isFa,
    toggle: ctx.toggle,
    setLang: ctx.setLang,
    text: (fa, en) => (ctx.isFa ? fa : en),
    num: (value) => (ctx.isFa ? toPersianDigits(String(value)) : String(value)),
  };
}
