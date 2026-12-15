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
import { PageHero } from "@/components/layout/page-hero";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { toPersianDigits } from "@/lib/design/numbers";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Surface } from "@/components/ui/surface";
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
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "lede")}
        actions={
          <>
            <Button asChild>
              <Link href="/recipes">{t(ui, "cta_recipes")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/log">{t(ui, "cta_log")}</Link>
            </Button>
          </>
        }
        aside={
          <Card className="items-center justify-center p-6">
            <PixelCrumb size={160} />
          </Card>
        }
      />

      {/* ---------------- manifesto ---------------- */}
      <PageSection tone="surface" ariaLabel={t(ui, "manifesto_title")}>
        <SectionHeader kicker={ui.manifesto_kicker} title={t(ui, "manifesto_title")} />

        <div className="grid gap-6 sm:grid-cols-2">
          {MANIFESTO.map((key, i) => (
            <Card key={key} interactive className="group gap-3 p-5 sm:p-6">
              <p
                aria-hidden
                className="font-mono text-xs font-bold tracking-widest text-brand-deep"
                dir="ltr"
              >
                {String(i + 1).padStart(2, "0")} /
              </p>
              <h3 className="font-display text-lg font-bold leading-7 sm:text-xl">
                {t(ui, `${key}_title`)}
              </h3>
              <p className="body-fa text-ink-soft">{t(ui, `${key}_text`)}</p>
            </Card>
          ))}
        </div>
      </PageSection>

      {/* ---------------- stats terminal ---------------- */}
      <PageSection tone="cream" reveal ariaLabel={t(ui, "stats_title")}>
        <SectionHeader kicker={ui.stats_kicker} title={t(ui, "stats_title")} />
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-base border-2 border-border bg-line shadow-hard lg:grid-cols-4">
          {statCells.map((cell) => (
            <div key={cell.label} className="bg-surface px-4 py-6 text-center">
              <dd
                dir={isFa ? "rtl" : "ltr"}
                className="font-mono text-4xl font-bold text-brand-deep sm:text-5xl"
              >
                {isFa ? toPersianDigits(cell.value.toLocaleString("en-US")) : String(cell.value).padStart(2, "0")}
              </dd>
              <dt className="mt-2 font-body text-xs font-semibold text-ink-soft">
                {cell.label}
              </dt>
            </div>
          ))}
        </dl>
      </PageSection>

      {/* ---------------- useful starting points ---------------- */}
      <PageSection tone="cream" ariaLabel={t(ui, "build_title")}>
        <SectionHeader
          kicker={ui.build_kicker}
          title={t(ui, "build_title")}
          description={t(ui, "build_sub")}
        />

        <div className="grid gap-4 md:grid-cols-3">
          {[
            { href: "/recipes", icon: BookOpen, title: t(ui, "start_recipes"), text: t(ui, "start_recipes_text") },
            { href: "/tools", icon: Calculator, title: t(ui, "start_tools"), text: t(ui, "start_tools_text") },
            { href: "/log", icon: NotebookPen, title: t(ui, "start_log"), text: t(ui, "start_log_text") },
          ].map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className="hover-lift group flex min-h-36 items-start gap-4 rounded-base border-2 border-border bg-secondary-background p-5 shadow-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-base border-2 border-border bg-mustard text-ink-on-accent"><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-bold">{title}</span>
                <span className="mt-1 block text-sm leading-6 text-ink-soft">{text}</span>
              </span>
              <DirectionalArrow className="mt-1 size-4 shrink-0 text-brand-deep" aria-hidden />
            </Link>
          ))}
        </div>
      </PageSection>

      {/* ---------------- keyboard keys ---------------- */}
      <PageSection tone="surface" border="none" ariaLabel={t(ui, "keys_title")}>
        <SectionHeader
          kicker={ui.keys_kicker}
          title={t(ui, "keys_title")}
          description={t(ui, "keys_sub")}
        />

        <ul className="grid gap-4 sm:grid-cols-2 lg:max-w-3xl">
          <Surface asChild variant="raised-sm">
            <li className="flex items-center gap-4 p-4">
              <kbd
                dir="ltr"
                className="inline-flex h-11 min-w-11 select-none items-center justify-center rounded-base border-2 border-border bg-cream px-2 font-mono text-sm font-bold shadow-hard-xs"
                aria-label="/"
              >
                /
              </kbd>
              <p className="text-sm font-bold">{t(ui, "key_slash_desc")}</p>
            </li>
          </Surface>
          <Surface asChild variant="raised-sm">
            <li className="flex items-center gap-4 p-4">
              <kbd
                dir="ltr"
                className="inline-flex h-11 select-none items-center justify-center rounded-base border-2 border-border bg-cream px-2.5 font-mono text-[10px] font-bold shadow-hard-xs"
                aria-label="Ctrl+P"
              >
                CTRL+P
              </kbd>
              <p className="text-sm font-bold">{t(ui, "key_print_desc")}</p>
            </li>
          </Surface>
          <Surface asChild variant="raised-sm">
            <li className="flex items-center gap-4 p-4">
              <kbd
                dir="ltr"
                className="inline-flex h-11 min-w-11 select-none items-center justify-center rounded-base border-2 border-border bg-cream px-2 font-mono text-sm font-bold shadow-hard-xs"
                aria-label="R"
              >
                R
              </kbd>
              <p className="text-sm font-bold">{t(ui, "key_random_desc")}</p>
            </li>
          </Surface>
        </ul>
      </PageSection>
    </div>
  );
}
