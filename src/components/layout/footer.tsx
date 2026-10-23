"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { Surface } from "@/components/ui/surface";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";

/**
 * BYTE footer — pinned to the bottom by mt-auto in the shell.
 * Ink block: large brand mark, worlds and menu navigation, compact sign-off.
 */
export function Footer() {
  const { getVerticals } = useContent();
  const { t, isFa } = useLanguage();
  const footer = UI.footer as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const verticals = orderVerticals(getVerticals());
  const menuItems: { href: string; label: string; icon: ByteIconName }[] = [
    { href: "/log", label: t(header, "articles"), icon: "articles" },
    { href: "/shop", label: t(header, "products"), icon: "shop" },
    { href: "/tools", label: t(header, "tools"), icon: "tools" },
    { href: "/search", label: t(header, "search"), icon: "search" },
    { href: "/about", label: t(footer, "about"), icon: "about" },
    { href: "/contact", label: t(footer, "contact"), icon: "contact" },
  ];
  const sectionTitleClass = isFa
    ? "body-fa text-sm font-bold"
    : "font-mono text-xs font-bold uppercase tracking-widest";

  return (
    <footer className="mt-auto border-t-2 border-ink bg-ink text-cream">
      <div className="mx-auto grid w-full max-w-[var(--shell-page)] grid-cols-1 gap-4 px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] sm:grid-cols-2 sm:px-6 xl:grid-cols-3">
        {/* Large typographic brand, matched to the header and readable on ink. */}
        <div className="flex h-full items-center justify-center">
          <Link href="/" aria-label="BYTE home" className="flex h-full w-full items-center justify-center p-4 sm:p-5">
            <ByteBrandLogo
              className="font-display text-7xl font-black tracking-[-0.075em] text-cream sm:text-8xl xl:text-9xl"
              pixelClassName="border-cream bg-cream"
              pixelSize="small"
            />
          </Link>
        </div>

        {/* worlds */}
        <Surface variant="raised" asChild className="p-4 sm:p-5">
          <nav aria-label={t(footer, "worlds")}>
            <h2 className="flex items-center gap-2 border-b-2 border-line pb-3 text-ink">
              <span className="size-2 border border-ink bg-mustard" aria-hidden />
              <span className={sectionTitleClass}>{t(footer, "worlds")}</span>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-2">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              return (
                <li key={v.id}>
                  <Link
                    href={verticalPageHref(v.id)}
                    {...c.data}
                    className="footer-world-link pressable-sm inline-flex min-h-11 w-full items-center justify-between gap-2 border-2 border-ink bg-surface px-2.5 py-2 text-sm font-semibold text-ink shadow-hard-xs transition-colors hover:bg-[var(--vertical-primary)] hover:text-[var(--vertical-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)]"
                  >
                    {isFa ? v.name_fa : v.name_en}
                    <span aria-hidden className={`inline-block size-2.5 shrink-0 border border-ink ${c.bg}`} />
                  </Link>
                </li>
              );
            })}
            </ul>
          </nav>
        </Surface>

        {/* menu */}
        <Surface variant="raised" asChild className="p-4 sm:p-5">
          <nav aria-label={t(footer, "menu")}>
            <h2 className="flex items-center gap-2 border-b-2 border-line pb-3 text-ink">
              <span className="size-2 border border-ink bg-brand" aria-hidden />
              <span className={sectionTitleClass}>{t(footer, "menu")}</span>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-2">
              {menuItems.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="footer-menu-link pressable-sm inline-flex min-h-11 w-full items-center gap-2 border-2 border-ink bg-surface px-2.5 py-2 text-sm font-semibold text-ink shadow-hard-xs transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <ByteIcon name={item.icon} className="size-4" />
                    <span className={isFa ? "body-fa" : "font-mono text-[10px] uppercase tracking-wider"}>
                      {item.label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </Surface>
      </div>

      <div className="border-t-2 border-cream/20 bg-ink">
        <div className="mx-auto flex w-full max-w-[var(--shell-page)] px-4 py-4 sm:px-6">
          <p className="font-mono text-xs tracking-widest text-muted-on-dark">{t(footer, "line")}</p>
        </div>
      </div>
    </footer>
  );
}
