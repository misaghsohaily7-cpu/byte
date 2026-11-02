"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/context/language-context";

/**
 * TabTitleSync — live tab-title switching (R2 closure regression fix).
 *
 * Server metadata stays UNTOUCHED: crawlers and view-source always see
 * the Persian `<title>` rendered by generateMetadata. This component
 * only mutates document.title after hydration, driven by the
 * LanguageContext (saved or toggled language).
 *
 * Title resolution order:
 *   1. live per-entity override — detail screens publish their bilingual
 *      name via setLiveTabTitle() (they already hold the data client-side,
 *      so this ships zero extra JSON);
 *   2. exact static map — mirrors every server shell's title verbatim;
 *   3. section fallback — dynamic prefixes before a detail screen hydrates;
 *   4. not-found fallback — doubles as the 404 title.
 */

type BilingualTitle = { fa: string; en: string };
type Lang = "fa" | "en";

/* ------------------------------------------------------------------ */
/* Live per-entity registry (published by detail screens)              */
/* ------------------------------------------------------------------ */

let liveTitle: BilingualTitle | null = null;
let liveVersion = 0;
const titleListeners = new Set<() => void>();

/**
 * Detail screens call this in an effect with their entity's bilingual
 * name (bare, no "| BYTE" suffix — the resolver adds it). Cleanup with
 * `setLiveTabTitle(null)` so a stale entity never leaks across routes.
 */
export function setLiveTabTitle(title: BilingualTitle | null): void {
  if (liveTitle === null && title === null) return;
  if (
    liveTitle !== null &&
    title !== null &&
    liveTitle.fa === title.fa &&
    liveTitle.en === title.en
  ) {
    return;
  }
  liveTitle = title;
  liveVersion += 1;
  titleListeners.forEach((notify) => notify());
}

function subscribeLive(notify: () => void): () => void {
  titleListeners.add(notify);
  return () => {
    titleListeners.delete(notify);
  };
}
const getLiveVersion = () => liveVersion;
const getServerLiveVersion = () => 0;

/* ------------------------------------------------------------------ */
/* Static map — mirrors the server generateMetadata titles verbatim    */
/* ------------------------------------------------------------------ */

const STATIC_TITLES: Record<string, BilingualTitle> = {
  "/": {
    fa: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
    en: "BYTE — Digital Food Culture",
  },
  "/recipes": { fa: "دستورها | BYTE", en: "RECIPES | BYTE" },
  "/log": { fa: "لاگ | BYTE", en: "THE LOG | BYTE" },
  "/tools": { fa: "آزمایشگاه بایت — BYTE LAB | BYTE", en: "THE LAB | BYTE" },
  "/shop": { fa: "قفسه‌ی بایت | BYTE", en: "THE PANTRY | BYTE" },
  "/cart": { fa: "سبد خرید | BYTE", en: "YOUR CART | BYTE" },
  "/search": { fa: "جستجو | BYTE", en: "SEARCH | BYTE" },
  "/favorites": { fa: "علاقه‌مندی‌ها | BYTE", en: "FAVORITES | BYTE" },
  "/about": { fa: "درباره | BYTE", en: "WHAT IS BYTE? | BYTE" },
  "/contact": { fa: "تماس | BYTE", en: "PING BYTE | BYTE" },
  "/partners": { fa: "همکاران بایت — BYTE Partners", en: "BYTE Partners" },
  "/login": { fa: "ورود | BYTE", en: "SIGN IN | BYTE" },
  "/register": { fa: "ثبت‌نام | BYTE", en: "REGISTER | BYTE" },
  "/forgot-password": { fa: "بازیابی رمز عبور | BYTE", en: "PASSWORD RECOVER | BYTE" },
  "/reset-password": { fa: "تعیین رمز جدید | BYTE", en: "PASSWORD RESET | BYTE" },
  "/me": { fa: "حساب من | BYTE", en: "MY ACCOUNT | BYTE" },
  "/club": { fa: "بایت کلاب | BYTE", en: "BYTE CLUB | BYTE" },
  "/playlists": { fa: "مجموعه‌ها | BYTE", en: "BYTE Collections | BYTE" },
};

/* Dynamic prefixes — shown until a detail screen publishes its entity. */
const SECTION_TITLES: ReadonlyArray<readonly [string, BilingualTitle]> = [
  ["/writers", { fa: "نویسندگان | BYTE", en: "WRITERS | BYTE" }],
  ["/members", { fa: "پروفایل اعضا | BYTE", en: "MEMBER PROFILES | BYTE" }],
  ["/creators", { fa: "سازندگان | BYTE", en: "CREATORS | BYTE" }],
  ["/partners", { fa: "همکاران بایت — BYTE Partners", en: "BYTE Partners" }],
  ["/recipes", { fa: "دستورها | BYTE", en: "RECIPES | BYTE" }],
  ["/log", { fa: "لاگ | BYTE", en: "THE LOG | BYTE" }],
  ["/tags", { fa: "برچسب | BYTE", en: "TAG | BYTE" }],
  ["/shop", { fa: "قفسه‌ی بایت | BYTE", en: "THE PANTRY | BYTE" }],
  /* MEGA P3 — /tools/<slug> calculators share the LAB title until their own
     metadata streams in; the old dead /tools/dough static entry is gone. */
  ["/tools", { fa: "آزمایشگاه بایت — BYTE LAB | BYTE", en: "THE LAB | BYTE" }],
];

/* Unknown paths retain the route's server-rendered metadata. A prefix match
   cannot prove that an arbitrary path is a 404, so not-found boundaries
   publish their own title instead of guessing here. */
function resolveTabTitle(pathname: string, lang: Lang): string | null {
  if (liveTitle) {
    const base = lang === "fa" ? liveTitle.fa : liveTitle.en;
    return `${base} | BYTE`;
  }
  const exact = STATIC_TITLES[pathname];
  if (exact) return lang === "fa" ? exact.fa : exact.en;
  const section = SECTION_TITLES.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (section) return lang === "fa" ? section[1].fa : section[1].en;
  return null;
}

/* ------------------------------------------------------------------ */
/* Component — mounted ONCE in the root layout, renders nothing        */
/* ------------------------------------------------------------------ */

export function TabTitleSync() {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const version = useSyncExternalStore(
    subscribeLive,
    getLiveVersion,
    getServerLiveVersion,
  );

  useEffect(() => {
    if (!pathname) return;
    const apply = () => {
      const next = resolveTabTitle(pathname, lang);
      if (next && document.title !== next) document.title = next;
    };
    apply();
    // Next.js re-commits route metadata after hydration (deferred metadata
    // streaming / Suspense resolution / RSC updates) and clobbers the live
    // title back to the FA server string. Watch <title> and win the race:
    // every external write triggers a re-apply. Our own write re-fires the
    // observer once, the equality guard stops the loop.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [lang, pathname, version]);

  return null;
}
