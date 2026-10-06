"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { UI, getVerticals } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";

/**
 * BYTE footer — pinned to the bottom by mt-auto in the shell.
 * Ink block: worlds nav, meta links, mono sign-off with safe-area padding.
 */
export function Footer() {
  const { t, isFa } = useLanguage();
  const footer = UI.footer as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const site = UI.site as Record<string, string>;
  const verticals = getVerticals();

  return (
    <footer className="mt-auto border-t-2 border-ink bg-ink text-cream">
      <div className="mx-auto grid w-full max-w-[var(--shell-page)] gap-8 px-4 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:grid-cols-3 sm:px-6">
        {/* brand — THE footer lock: wordmark + blinking cursor (the ONLY
            surface allowed the caret; dot stays brand-red in both themes) */}
        <div>
          <p dir="ltr" className="flex text-2xl font-bold">
            <ByteWordmark size={24} className="font-display font-bold" cursor />
          </p>
          <p className="body-fa mt-2 max-w-[30ch] text-muted-on-dark">
            {t(site, "tagline")}
          </p>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-mustard">
            {t(footer, "made")}
          </p>
        </div>

        {/* worlds */}
        <nav aria-label={t(footer, "worlds")}>
          <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-mustard">
            {t(footer, "worlds")}
          </p>
          <ul className="space-y-2">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              return (
                <li key={v.id}>
                  <Link
                    href={`/recipes?vertical=${v.id}`}
                    className="footer-link inline-flex items-center gap-2 text-sm hover:text-mustard"
                  >
                    <span aria-hidden {...c.data} className={`inline-block h-2 w-2 border border-cream/40 ${c.bg}`} />
                    {isFa ? v.name_fa : v.name_en}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* menu */}
        <nav aria-label={t(footer, "menu")}>
          <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-mustard">
            {t(footer, "menu")}
          </p>
          <ul className="space-y-2 font-mono text-xs uppercase tracking-widest">
            <li><Link href="/log" className="footer-link hover:text-mustard">{t(header, "articles")}</Link></li>
            <li><Link href="/shop" className="footer-link hover:text-mustard">{t(header, "products")}</Link></li>
            <li><Link href="/tools" className="footer-link hover:text-mustard">{t(header, "tools")}</Link></li>
            <li><Link href="/search" className="footer-link hover:text-mustard">{t(header, "search")}</Link></li>
            <li><Link href="/about" className="footer-link hover:text-mustard">{t(footer, "about")}</Link></li>
            <li><Link href="/contact" className="footer-link hover:text-mustard">{t(footer, "contact")}</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-cream/20">
        <div className="mx-auto flex w-full max-w-[var(--shell-page)] flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="font-mono text-xs tracking-widest">{t(footer, "line")}</p>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            {/* terminal shortcut hints — the real global keys, documented in place */}
            <p dir="ltr" className="font-mono text-[10px] tracking-widest text-muted-on-dark">
              KEYS:{" "}
              <kbd className="border border-cream/40 px-1 py-0.5 text-cream/90">/</kbd> SEARCH ·{" "}
              <kbd className="border border-cream/40 px-1 py-0.5 text-cream/90">R</kbd> RANDOM ·{" "}
              <kbd className="border border-cream/40 px-1 py-0.5 text-cream/90">CTRL+P</kbd> PRINT
            </p>
            <p dir="ltr" className="font-mono text-[10px] tracking-widest text-muted-on-dark">
              BYTE.BUILD v1.0.0 · 8/8 STEPS · SSR-NATIVE · STATIC-READY
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
