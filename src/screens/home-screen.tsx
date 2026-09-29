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
import { ArrowLeft, ArrowRight, Dices } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import {
  UI,
  getDataStats,
  getLatestArticles,
  getRecipes,
  getFeaturedRecipe,
  getRandomVariation,
  getVerticals,
} from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { MarqueeStrip } from "@/components/layout/marquee";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { ImageFrame } from "@/components/retro/image-frame";
import { SpecBadge } from "@/components/retro/spec-badge";
import { ArticleCard } from "@/components/retro/article-card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

function SectionHeading({
  kicker,
  title,
}: {
  kicker: string;
  title: string;
}) {
  return (
    <div className="mb-6">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
        {kicker}
      </p>
      <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{title}</h2>
    </div>
  );
}

export function HomeScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const difficulty = UI.difficulty as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const about = UI.about as Record<string, string>;
  const { toast } = useToast();
  const router = useRouter();
  const [email, setEmail] = useState("");

  const verticals = getVerticals();
  const featured = getFeaturedRecipe();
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
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1fr_auto] md:py-16">
          <div>
            <p data-hero="kicker" className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.25em] text-brand-deep">
              {t(ui, "kicker")}
            </p>
            <h1 data-hero="title" className="font-display text-4xl font-bold leading-[1.1] sm:text-5xl md:text-6xl">
              {t(ui, "hero_title")}
            </h1>
            <p data-hero="sub" className="mt-5 max-w-[60ch] text-start text-base leading-8 text-ink-soft md:text-lg">
              {t(ui, "hero_sub")}
            </p>
            <div data-hero="ctas" className="mt-7 flex flex-wrap items-center gap-4">
              <RetroButton asChild tone="primary">
                <Link href="/recipes">
                  {t(ui, "cta_recipes")}
                  <Arrow className="h-4 w-4" aria-hidden />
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
          <div data-hero="crumb" className="justify-self-center md:justify-self-end">
            <PixelCrumb size={150} />
            <p className="mt-3 text-center font-pixel text-[9px] text-ink-soft">CRUMB SAYS HI</p>
          </div>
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

      {/* ---------------- 4 world cards ---------------- */}
      <section data-reveal aria-label={t(ui, "worlds_title")} className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <SectionHeading kicker="// WORLDS.SYS" title={t(ui, "worlds_title")} />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              const count = getRecipes(v.id).length;
              return (
                <Link
                  key={v.id}
                  href={`/recipes?vertical=${v.id}`}
                  {...c.data}
                  className={`group flex min-h-36 flex-col justify-between border-2 border-ink p-4 shadow-hard hover-lift ${c.bg} ${c.text}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-display text-xl font-bold uppercase sm:text-2xl">
                      {isFa ? v.name_fa : v.name_en}
                    </span>
                    <Arrow className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5" aria-hidden />
                  </div>
                  <div>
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

      {/* ---------------- featured recipe ---------------- */}
      <section data-reveal aria-label={t(ui, "featured_title")} className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <SectionHeading kicker="// FEATURED.LOAD" title={t(ui, "featured_title")} />
          {featured ? (
            <div className="grid items-center gap-6 md:grid-cols-2">
              <ImageFrame
                src={featured.image}
                alt={isFa ? featured.title_fa : featured.title_en}
                label={`${featured.slug.toUpperCase()}.SVG`}
                aspect="aspect-[4/3]"
                className="shadow-hard hover-lift"
              />
              <div>
                <div className="mb-4 flex flex-wrap gap-2">
                  <SpecBadge
                    label={t(ui, "time_label")}
                    value={`${featured.prep_min + featured.cook_min} ${t(ui, "min")}`}
                  />
                  <SpecBadge
                    label={t(ui, "difficulty_label")}
                    value={t(difficulty, featured.difficulty)}
                  />
                  <SpecBadge
                    label={t(ui, "variations_label")}
                    value={String(featured.variations.length).padStart(2, "0")}
                  />
                </div>
                <h3 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
                  {isFa ? featured.title_fa : featured.title_en}
                </h3>
                <p className="mt-3 max-w-[60ch] text-start leading-7 text-ink-soft">
                  {isFa ? featured.description_fa : featured.description_en}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <RetroButton asChild tone="primary">
                    <Link href={`/recipes/${featured.slug}`}>
                      {t(ui, "see_recipe")}
                      <Arrow className="h-4 w-4" aria-hidden />
                    </Link>
                  </RetroButton>
                  <span className="font-mono text-[11px] tracking-widest text-ink-soft">
                    {featured.variations.length}× VARIATIONS · {featured.vertical.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* empty database — honest retro empty state, same pattern as shop/log */
            <div className="flex flex-col items-center border-2 border-dashed border-line py-16 text-center">
              <PixelCrumb size={100} />
              <p className="mt-6 max-w-[40ch] font-display text-lg font-bold">
                {t(ui, "featured_empty")}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_RECIPES</p>
            </div>
          )}
        </div>
      </section>

      {/* ---------------- latest articles ---------------- */}
      <section data-reveal aria-label={t(ui, "latest_en")} className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
          <SectionHeading kicker="// LOG.TAIL -3" title={t(ui, "latest_en")} />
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
                <p className="mt-2 max-w-[55ch] text-sm leading-6 text-cream/80">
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
