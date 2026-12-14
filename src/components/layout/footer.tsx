"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { ByteBrandLogo } from "@/components/brand/byte-brand-logo";
import { ByteIcon, type ByteIconName } from "@/components/brand/byte-icon";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";
import type { SiteConfig } from "@/lib/site-config";

/**
 * BYTE footer — pinned to the bottom by mt-auto in the shell.
 * Ink block: large brand mark, worlds and menu navigation, compact sign-off.
 */
export function Footer({ footerConfig }: { footerConfig?: SiteConfig["footer"] }) {
  const { getVerticals } = useContent();
  const { t, isFa } = useLanguage();
  const footer = UI.footer as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const verticals = orderVerticals(getVerticals());
  const tagline =
    (isFa ? footerConfig?.taglineFa : footerConfig?.taglineEn)?.trim() ||
    (isFa
      ? "فرهنگ آشپزی مدرن — دستورهای امتحان‌شده، ابزارهای دقیق و مقاله‌های کاربردی."
      : "Digital food culture — recipes, tools, and precision culinary notes.");
  const socialLinks = [
    footerConfig?.instagramUrl ? { label: "Instagram", href: footerConfig.instagramUrl } : null,
    footerConfig?.telegramUrl ? { label: "Telegram", href: footerConfig.telegramUrl } : null,
    footerConfig?.youtubeUrl ? { label: "YouTube", href: footerConfig.youtubeUrl } : null,
    footerConfig?.supportEmail ? { label: footerConfig.supportEmail, href: `mailto:${footerConfig.supportEmail}` } : null,
    footerConfig?.supportPhone ? { label: footerConfig.supportPhone, href: `tel:${footerConfig.supportPhone.replace(/\s+/g, "")}` } : null,
  ].filter((item): item is { label: string; href: string } => Boolean(item));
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
    <footer className="cv-auto mt-auto border-t-2 border-border bg-ink text-cream">
      <div className="mx-auto grid w-full max-w-[var(--shell-page)] grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 lg:py-12">
        {/* Clean editorial brand anchor, readable on ink in both themes. */}
        <div className="flex flex-col items-start justify-between gap-4 sm:col-span-2 lg:col-span-1">
          <Link href="/" aria-label={isFa ? "صفحهٔ اصلی بایت" : "BYTE home"} className="byte-logo-trigger inline-flex items-center">
            <ByteBrandLogo
              animated
              className="font-display text-5xl font-black tracking-[-0.07em] text-cream sm:text-6xl"
            />
            <span className="sr-only">{isFa ? "صفحهٔ اصلی بایت" : "BYTE home"}</span>
          </Link>
          <p className="max-w-[34ch] text-xs leading-6 text-muted-on-dark">
            {tagline}
          </p>
          {socialLinks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target={social.href.startsWith("https://") ? "_blank" : undefined}
                  rel={social.href.startsWith("https://") ? "noopener noreferrer" : undefined}
                  dir="ltr"
                  className="inline-flex items-center rounded-base border border-panel-text/20 px-2.5 py-1 font-mono text-[10px] font-bold text-cream/85 transition-colors hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
                >
                  {social.label}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* worlds */}
        <nav aria-label={t(footer, "worlds")}>
          <h2 className="flex items-center gap-2 border-b border-panel-text/15 pb-3 text-cream">
            <span className="size-2 rounded-[2px] bg-mustard" aria-hidden />
            <span className={sectionTitleClass}>{t(footer, "worlds")}</span>
          </h2>
          <ul className="mt-3.5 grid grid-cols-2 gap-2">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              return (
                <li key={v.id}>
                  <Link
                    href={verticalPageHref(v.id)}
                    {...c.data}
                    className="footer-world-link group inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-base border border-panel-text/15 bg-panel-text/[0.04] px-3 py-2 text-sm font-medium leading-snug text-cream transition-colors hover:border-[var(--vertical-primary)] hover:bg-[var(--vertical-primary)] hover:text-[var(--vertical-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mustard"
                  >
                    <span className="truncate">{isFa ? v.name_fa : v.name_en}</span>
                    <span aria-hidden className={`inline-block size-2.5 shrink-0 rounded-[2px] ${c.bg}`} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* menu */}
        <nav aria-label={t(footer, "menu")}>
          <h2 className="flex items-center gap-2 border-b border-panel-text/15 pb-3 text-cream">
            <span className="size-2 rounded-[2px] bg-brand" aria-hidden />
            <span className={sectionTitleClass}>{t(footer, "menu")}</span>
          </h2>
          <ul className="mt-3.5 grid grid-cols-2 gap-2">
            {menuItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="footer-menu-link group inline-flex min-h-11 w-full items-center gap-2.5 rounded-base border border-panel-text/15 bg-panel-text/[0.04] px-3 py-2 text-sm font-medium leading-snug text-cream transition-colors hover:border-mustard hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mustard"
                >
                  <ByteIcon name={item.icon} className="size-4 shrink-0 opacity-80 transition-opacity group-hover:opacity-100" />
                  <span className={isFa ? "body-fa" : "font-mono text-[10px] uppercase tracking-wider"}>
                    {item.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-panel-text/15 bg-ink">
        <div className="mx-auto flex w-full max-w-[var(--shell-page)] items-center justify-between gap-4 px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
          <p className="font-mono text-xs tracking-widest text-muted-on-dark">{t(footer, "line")}</p>
        </div>
      </div>
    </footer>
  );
}
