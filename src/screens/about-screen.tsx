"use client";

/**
 * /about — the BYTE origin story (R2: real server route — metadata lives in the page).
 * Editorial-retro layout: hero with pixel CRUMB · MANIFESTO (4 principles) ·
 * live content counters · practical starting points ·
 * KEYS.SYS keyboard shortcuts · CTA keys to recipes/log.
 */

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { ArrowUpLeft, ArrowUpRight, BookOpen, Calculator, NotebookPen } from "lucide-react";

const MANIFESTO = ["m1", "m2", "m3", "m4"] as const;

export function AboutScreen() {
  const { getDataStats } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.about as Record<string, string>;
  const stats = getDataStats();

  const statCells = [
    { label: t(ui, "stat_families"), value: stats.families },
    { label: t(ui, "stat_variations"), value: stats.variations },
    { label: t(ui, "stat_articles"), value: stats.articles },
    { label: t(ui, "stat_worlds"), value: stats.worlds },
  ];
  const DirectionalArrow = isFa ? ArrowUpLeft : ArrowUpRight;

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: t(ui, "title") }]} />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-[1fr_220px]">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.kicker}
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl">
              {t(ui, "title")}
            </h1>
            <p className="mt-5 max-w-[62ch] text-base leading-8 text-ink-soft sm:text-lg sm:leading-9">
              {t(ui, "lede")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <RetroButton asChild tone="primary" className="font-mono text-xs">
                <Link href="/recipes">{t(ui, "cta_recipes")}</Link>
              </RetroButton>
              <RetroButton asChild tone="secondary" className="font-mono text-xs">
                <Link href="/log">{t(ui, "cta_log")}</Link>
              </RetroButton>
            </div>
          </div>
          <div className="hidden justify-center lg:flex" aria-hidden>
            <PixelCrumb size={180} />
          </div>
        </div>
      </section>

      {/* ---------------- manifesto ---------------- */}
      <section aria-label={t(ui, "manifesto_title")} className="border-b-2 border-ink bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.manifesto_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {t(ui, "manifesto_title")}
          </h2>

          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {MANIFESTO.map((key, i) => (
              <article
                key={key}
                className="group border-2 border-ink bg-cream p-5 shadow-hard hover-lift sm:p-6"
              >
                <p
                  aria-hidden
                  className="font-mono text-xs font-bold tracking-widest text-brand-deep"
                  dir="ltr"
                >
                  {String(i + 1).padStart(2, "0")} /
                </p>
                <h3 className="mt-3 font-display text-lg font-bold leading-7 sm:text-xl">
                  {t(ui, `${key}_title`)}
                </h3>
                <p className="mt-2 text-sm leading-7 text-ink-soft">{t(ui, `${key}_text`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- stats terminal ---------------- */}
      <section aria-label={t(ui, "stats_title")} data-reveal className="border-b-2 border-ink bg-ink text-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-mustard">
            {ui.stats_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold">{t(ui, "stats_title")}</h2>
          <dl className="mt-7 grid grid-cols-2 gap-px overflow-hidden border-2 border-cream/25 bg-cream/25 lg:grid-cols-4">
            {statCells.map((cell) => (
              <div key={cell.label} className="bg-ink px-4 py-6 text-center">
                <dd
                  dir="ltr"
                  className="font-mono text-4xl font-bold text-mustard sm:text-5xl"
                >
                  {String(cell.value).padStart(2, "0")}
                </dd>
                <dt className="mt-2 font-mono text-[10px] uppercase tracking-[0.25em] text-cream/70">
                  {cell.label}
                </dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------- useful starting points ---------------- */}
      <section aria-label={t(ui, "build_title")} className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.build_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {t(ui, "build_title")}
          </h2>
          <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(ui, "build_sub")}</p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              { href: "/recipes", icon: BookOpen, title: t(ui, "start_recipes"), text: t(ui, "start_recipes_text") },
              { href: "/tools", icon: Calculator, title: t(ui, "start_tools"), text: t(ui, "start_tools_text") },
              { href: "/log", icon: NotebookPen, title: t(ui, "start_log"), text: t(ui, "start_log_text") },
            ].map(({ href, icon: Icon, title, text }) => (
              <Link key={href} href={href} className="group flex min-h-36 items-start gap-4 border-2 border-ink bg-surface p-5 shadow-hard-sm transition-transform hover:-translate-y-1 hover:shadow-hard focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <span className="flex size-11 shrink-0 items-center justify-center border-2 border-ink bg-mustard text-ink"><Icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-bold">{title}</span>
                  <span className="mt-1 block text-sm leading-6 text-ink-soft">{text}</span>
                </span>
                <DirectionalArrow className="mt-1 size-4 shrink-0 text-brand-deep transition-transform group-hover:-translate-y-1" aria-hidden />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- keyboard keys ---------------- */}
      <section aria-label={t(ui, "keys_title")} className="bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.keys_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold">{t(ui, "keys_title")}</h2>
          <p className="mt-2 max-w-[55ch] text-sm leading-6 text-ink-soft">{t(ui, "keys_sub")}</p>

          <ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:max-w-3xl">
            <li className="flex items-center gap-4 border-2 border-ink bg-cream p-4">
              <kbd
                dir="ltr"
                className="inline-flex h-11 min-w-11 select-none items-center justify-center surface-raised-sm px-2 font-mono text-sm font-bold"
                aria-label="/"
              >
                /
              </kbd>
              <p className="text-sm font-bold">{t(ui, "key_slash_desc")}</p>
            </li>
            <li className="flex items-center gap-4 border-2 border-ink bg-cream p-4">
              <kbd
                dir="ltr"
                className="inline-flex h-11 select-none items-center justify-center surface-raised-sm px-2 font-mono text-[10px] font-bold"
                aria-label="Ctrl+P"
              >
                CTRL+P
              </kbd>
              <p className="text-sm font-bold">{t(ui, "key_print_desc")}</p>
            </li>
            <li className="flex items-center gap-4 border-2 border-ink bg-cream p-4">
              <kbd
                dir="ltr"
                className="inline-flex h-11 min-w-11 select-none items-center justify-center surface-raised-sm px-2 font-mono text-sm font-bold"
                aria-label="R"
              >
                R
              </kbd>
              <p className="text-sm font-bold">{t(ui, "key_random_desc")}</p>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
