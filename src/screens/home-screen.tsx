"use client";

/**
 * HOME — the real landing page.
 * hero (headline + CRUMB) · marquee · 4 world cards · featured recipe ·
 * 3 latest articles · dummy newsletter. All copy from src/data (ui.json +
 * content JSONs) via the data layer.
 */

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock3, Dices, Utensils } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { MarqueeStrip } from "@/components/layout/marquee";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { ArticleCard } from "@/components/retro/article-card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { RecipeFamily } from "@/data/types";

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="mb-6">
      <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
    </div>
  );
}

export function HomeScreen({ featuredRecipe }: { featuredRecipe?: RecipeFamily }) {
  const { getDataStats, getLatestArticles, getRecipes, getVertical, getRandomVariation, getVerticals } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const difficulty = UI.difficulty as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const about = UI.about as Record<string, string>;
  const { toast } = useToast();
  const router = useRouter();
  const [email, setEmail] = useState("");

  const verticals = orderVerticals(getVerticals());
  const featuredVertical = featuredRecipe ? getVertical(featuredRecipe.vertical) : undefined;
  const featuredColor = getVerticalColor(featuredVertical?.color ?? "mustard");
  const latest = getLatestArticles(3);
  const stats = getDataStats();
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  function onSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      toast({ description: t(ui, "news_error") });
      return;
    }
    toast({ description: t(ui, "news_ok") });
    setEmail("");
  }

  /* dice key — a random variation deep link, thrown client-side on click */
  function onRandom() {
    const pick = getRandomVariation();
    if (!pick) return; // empty snapshot — nothing to jump to yet
    router.push(`/recipes/${pick.recipeSlug}/${pick.variationSlug}`);
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl items-stretch gap-6 px-4 py-7 sm:px-6 sm:py-10 md:gap-8 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)]">
          <div data-hero="copy" className="relative flex flex-col justify-center overflow-hidden surface-raised-lg bg-surface p-5 ps-7 sm:p-8 sm:ps-10">
            <span aria-hidden className="absolute inset-y-0 start-0 w-2 bg-brand-deep" />
            <div className="mb-3 flex items-center gap-3">
              <p data-hero="kicker" className="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-brand-deep">
                {t(ui, "kicker")}
              </p>
              <span aria-hidden className="h-px w-10 bg-brand/50" />
              <span dir="ltr" className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-ink-soft">BYTE.FOOD</span>
            </div>
            <h1 data-hero="title" className="font-display text-4xl font-bold leading-[1.1] sm:text-5xl md:text-6xl">
              {t(ui, "hero_title")}
            </h1>
            <p data-hero="sub" className="body-fa-lg mt-5 max-w-[60ch] text-start text-ink-soft md:text-lg">
              {t(ui, "hero_sub")}
            </p>
            <div data-hero="ctas" className="mt-7 flex flex-wrap items-center gap-4">
              <RetroButton asChild tone="primary">
                <Link href="/recipes" className="group/hero-cta">
                  {t(ui, "cta_recipes")}
                  <Arrow className="h-4 w-4 transition-transform duration-200 ease-out group-hover/hero-cta:translate-x-1 rtl:group-hover/hero-cta:-translate-x-1 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                </Link>
              </RetroButton>
              <RetroButton asChild tone="secondary">
                <Link href="/log">{t(ui, "cta_log")}</Link>
              </RetroButton>
              <RetroButton
                tone="ghost"
                onClick={onRandom}
                aria-label={t(ui, "random_aria")}
                title={t(ui, "random_aria")}
                className="group font-mono text-sm"
              >
                <Dices
                  className="h-4 w-4 transition-transform duration-300 group-hover:rotate-180"
                  aria-hidden
                />
                <span dir="ltr">{t(ui, "random")}</span>
              </RetroButton>
            </div>
          </div>
          {featuredRecipe ? (
            <Link
              href={`/recipes/${featuredRecipe.slug}`}
              aria-label={`${t(ui, "see_recipe")}: ${isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}`}
              {...featuredColor.data}
              className="group/spotlight relative grid min-w-0 overflow-hidden surface-raised-lg bg-ink text-cream hover-lift-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand sm:grid-cols-2 motion-reduce:transform-none"
            >
              <div className="group/spotlight-media relative aspect-[4/3] min-h-56 overflow-hidden bg-[var(--vertical-muted)] sm:aspect-auto sm:min-h-[22rem]">
                {isPlaceholderImage(featuredRecipe.image) ? (
                  <div className="flex h-full items-center justify-center bg-[var(--vertical-muted)]">
                    <Utensils className="h-20 w-20 text-[var(--vertical-primary)] transition-transform duration-300 ease-out group-hover/spotlight:scale-110 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                  </div>
                ) : (
                  <img
                    src={featuredRecipe.image}
                    alt={isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                    fetchPriority="high"
                    loading="eager"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.045] motion-reduce:transform-none motion-reduce:transition-none"
                  />
                )}
                <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-ink/25 via-transparent to-cream/10" />
                <Badge
                  variant="mustard"
                  className="absolute start-4 top-4 px-3 py-1.5 text-[9px] tracking-[0.2em] shadow-hard-sm"
                >
                  {t(ui, "featured_title")}
                </Badge>
                <span aria-hidden className="absolute end-4 top-4 flex h-[3.4rem] w-[3.4rem] items-center justify-center border-2 border-ink bg-cream shadow-hard-sm">
                  <PixelCrumb size={42} />
                </span>
                <span dir="ltr" className="absolute bottom-4 start-4 border-2 border-ink bg-cream px-2.5 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-ink shadow-hard-sm">
                  BYTE.FOOD / 01
                </span>
              </div>
              <div className="relative flex min-w-0 flex-col justify-between gap-6 bg-ink p-5 ps-7 sm:p-6 sm:ps-8 lg:p-7 lg:ps-9">
                <span aria-hidden className={`absolute inset-y-0 start-0 w-2 ${featuredColor.bg}`} />
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Badge variant="vertical" className="max-w-[70%] px-2 py-1 text-[9px] tracking-[0.16em]">
                      {featuredVertical ? (isFa ? featuredVertical.name_fa : featuredVertical.name_en) : featuredRecipe.category}
                    </Badge>
                    <span dir="ltr" className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-cream/80">
                      <Clock3 className="h-3.5 w-3.5 text-leaf" aria-hidden />
                      {featuredRecipe.prep_min + featuredRecipe.cook_min} {t(ui, "min")}
                    </span>
                  </div>
                  <h2 dir="auto" className="mt-5 font-display text-2xl font-bold leading-tight text-cream sm:text-3xl">
                    {isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                  </h2>
                  <p className="body-fa mt-3 line-clamp-3 max-w-[60ch] text-sm leading-6 text-cream/75">
                    {isFa ? featuredRecipe.description_fa : featuredRecipe.description_en}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream/20 pt-4">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-cream/70">
                    {String(featuredRecipe.variations.length).padStart(2, "0")} {t(ui, "variations_label")}
                  </span>
                  <span className="inline-flex min-h-10 items-center gap-2 border-2 border-ink bg-mustard px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-on-accent shadow-hard-sm transition-colors duration-150 group-hover/spotlight:bg-amber">
                    <span>{t(ui, "see_recipe")}</span>
                    <Arrow className="h-4 w-4 transition-transform duration-300 ease-out group-hover/spotlight:translate-x-2 group-hover/spotlight:scale-110 rtl:group-hover/spotlight:-translate-x-2 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                  </span>
                </div>
              </div>
            </Link>
          ) : (
            <div data-hero="crumb" className="justify-self-center lg:justify-self-end">
              <PixelCrumb size={150} />
              <p className="mt-3 text-center font-pixel text-[9px] text-ink-soft">CRUMB SAYS HI</p>
            </div>
          )}
        </div>
      </section>

      <MarqueeStrip />

      {/* ---------------- STATS.SYS — live content counters from the data layer ---------------- */}
      <section aria-label={t(about, "stats_title")} className="border-b-2 border-ink bg-ink">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest text-cream/70 sm:px-6">
          <span className="text-mustard">$ STATS --LIVE</span>
          <span aria-hidden className="text-cream/30">|</span>
          {[
            [stats.families, t(about, "stat_families")],
            [stats.variations, t(about, "stat_variations")],
            [stats.articles, t(about, "stat_articles")],
            [stats.worlds, t(about, "stat_worlds")],
          ].map(([value, label]) => (
            <span key={label} className="inline-flex items-baseline gap-1.5">
              <span dir="ltr" className="font-bold text-mustard">
                {String(value).padStart(2, "0")}
              </span>
              {label}
            </span>
          ))}
          <span aria-hidden className="ms-auto inline-block h-3 w-2 animate-blink bg-mustard" />
        </div>
      </section>

      {/* ---------------- BYTE vertical portals ---------------- */}
      <section data-reveal aria-label={t(ui, "worlds_title")} className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <SectionHeading title={t(ui, "worlds_title")} />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-3">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              const count = getRecipes(v.id).length;
              return (
                <Link
                  key={v.id}
                  href={verticalPageHref(v.id)}
                  {...c.data}
                  className="group isolate relative flex min-h-36 flex-col justify-between overflow-hidden surface-raised p-4 text-ink transition-colors duration-500 ease-out hover:text-cream focus-visible:text-cream hover-lift"
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 z-0 origin-right scale-x-0 bg-[var(--vertical-primary)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
                  />
                  <span aria-hidden className={`absolute inset-y-0 start-0 z-10 w-2 border-e-2 border-ink ${c.bg}`} />
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <span className="font-display text-xl font-bold uppercase sm:text-2xl">
                      {isFa ? v.name_fa : v.name_en}
                    </span>
                  <Arrow className="h-5 w-5 shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-2 group-hover:scale-110 rtl:group-hover:-translate-x-2 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                  </div>
                  <div className="relative z-10">
                    <p className="hidden text-xs leading-5 opacity-90 sm:block">
                      {isFa ? v.tagline_fa : v.tagline_en}
                    </p>
                    <p className="mt-3 font-mono text-[11px] font-bold tracking-widest">
                      {String(count).padStart(2, "0")} {t(ui, "recipes_count")}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* The public recipe spotlight is rendered inside the opening hero. */}

      {/* ---------------- latest articles ---------------- */}
      <section data-reveal aria-label={t(ui, "latest_en")} className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <SectionHeading title={t(ui, "latest_en")} />
          <div className="grid gap-6 md:grid-cols-3">
            {latest.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- newsletter (dummy) ---------------- */}
      <section data-reveal aria-label={t(ui, "news_title")} className="bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <div className="border-2 border-ink bg-ink p-6 text-cream shadow-hard sm:p-10">
            <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
              <div>
                <span
                  aria-hidden
                  className="inline-block border-2 border-mustard px-2 py-1 font-pixel text-[9px] leading-none text-mustard"
                >
                  {ui.news_badge}
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                  {t(ui, "news_title")}
                </h2>
                <p className="body-fa mt-2 max-w-[55ch] text-muted-on-dark">
                  {t(ui, "news_text")}
                </p>
              </div>
              <form onSubmit={onSubscribe} className="flex w-full max-w-md gap-3 md:w-auto">
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t(ui, "news_placeholder")}
                  aria-label={t(ui, "news_placeholder")}
                  className="h-12 rounded-none border-2 border-cream bg-surface font-mono text-sm shadow-hard-sm focus-visible:ring-mustard"
                />
                <RetroButton type="submit" tone="mustard" className="h-12 shrink-0 px-4 font-mono text-sm">
                  {t(ui, "news_button")}
                </RetroButton>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
