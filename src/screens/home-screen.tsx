"use client";

/**
 * HOME — clean landing page.
 * Hero (headline + instant search + quick chips + clean featured spotlight) ·
 * compact 6-column world portals with inline live stats · playlists.
 */

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock3, Dices, Search, Utensils } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { RecipeCardSummary } from "@/data/types";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { toPersianDigits } from "@/lib/design/numbers";
import { AdSlot } from "@/components/ads/ad-slot";
import { ContinueStrip } from "@/components/retro/continue-strip";
import { PlaylistShelf } from "@/components/retro/playlist-shelf";
import type { HomePortalItem } from "@/lib/homepage-portal";
import type { PublicAdBanner } from "@/lib/repositories/ads";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { DEFAULT_SITE_CONFIG, type SiteConfig } from "@/lib/site-config";

const QUICK_SEARCH_CHIPS = {
  fa: ["نان", "پیتزا", "اسپرسو", "مرغ"],
  en: ["Bread", "Pizza", "Espresso", "Chicken"],
} as const;

function isLocalRaster(src: string): boolean {
  return src.startsWith("/") && !src.startsWith("//") && /\.(?:avif|jpe?g|png|webp)(?:[?#]|$)/i.test(src);
}

function formatCount(value: number, isFa: boolean): string {
  return isFa ? toPersianDigits(value.toLocaleString("en-US")) : value.toLocaleString("en-US");
}

export function HomeScreen({
  featuredRecipe,
  playlists = [],
  heroMosaicItems = [],
  heroBelowAd = null,
  siteConfig = DEFAULT_SITE_CONFIG,
}: {
  featuredRecipe?: RecipeCardSummary;
  playlists?: PublicPlaylistSummary[];
  heroMosaicItems?: HomePortalItem[];
  heroBelowAd?: PublicAdBanner | null;
  siteConfig?: SiteConfig;
}) {
  const { getDataStats, getRecipes, getArticles, getVertical, getRandomVariation, getVerticals } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const about = UI.about as Record<string, string>;
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");

  const verticals = orderVerticals(getVerticals());
  const liveTools = CALCULATORS.filter((calculator) => calculator.status === "live");
  const featuredImage =
    featuredRecipe?.slug === "mexican-chicken-fajitas-mexican-chicken-fajitas" && isPlaceholderImage(featuredRecipe.image)
      ? "/img/mexican-chicken-fajitas-spotlight.webp"
      : featuredRecipe?.image;
  const featuredVertical = featuredRecipe ? getVertical(featuredRecipe.vertical) : undefined;
  const featuredColor = getVerticalColor(featuredVertical?.color ?? "mustard");
  const stats = getDataStats();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const customChips = isFa ? siteConfig.hero.quickChipsFa : siteConfig.hero.quickChipsEn;
  const quickChips = customChips.length > 0 ? customChips : (isFa ? QUICK_SEARCH_CHIPS.fa : QUICK_SEARCH_CHIPS.en);
  const heroKicker = (isFa ? siteConfig.hero.kickerFa : siteConfig.hero.kickerEn).trim() || t(ui, "kicker");
  const heroTitle = (isFa ? siteConfig.hero.titleFa : siteConfig.hero.titleEn).trim() || t(ui, "hero_title");
  const heroSub = (isFa ? siteConfig.hero.subFa : siteConfig.hero.subEn).trim() || t(ui, "hero_sub");
  const showMosaic = siteConfig.sections.showMosaic && heroMosaicItems.length > 0;

  function onRandom() {
    const pick = getRandomVariation();
    if (!pick) return;
    router.push(`/recipes/${pick.recipeSlug}/${pick.variationSlug}`);
  }

  function onHeroSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* ---------------- hero portal command bar + bento mosaic ---------------- */}
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-9 space-y-6">
          <div
            data-hero="copy"
            className="relative grid gap-5 overflow-hidden rounded-base border-2 border-border bg-surface p-5 ps-6 shadow-hard-lg sm:p-7 sm:ps-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center"
          >
            <span aria-hidden className="absolute inset-y-0 start-0 w-2 border-e-2 border-border bg-brand" />
            <div>
              <p
                data-hero="kicker"
                className={cn(
                  "mb-2 font-semibold text-brand-deep",
                  isFa ? "font-body text-xs" : "font-mono text-xs uppercase tracking-[0.22em]",
                )}
              >
                {heroKicker}
              </p>
              <h1 data-hero="title" className="font-display text-3xl font-bold leading-[1.14] sm:text-4xl">
                {heroTitle}
              </h1>
              <p data-hero="sub" className="body-fa mt-2.5 max-w-[58ch] text-sm leading-7 text-ink-soft sm:text-base">
                {heroSub}
              </p>
            </div>

            <div className="space-y-3">
              {/* immediate recipe search */}
              <form onSubmit={onHeroSearch} role="search" className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                  <Input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={t(ui, "hero_search_ph")}
                    aria-label={t(ui, "hero_search_ph")}
                    className="h-12 border-2 border-border bg-cream ps-10 pe-3 font-body text-sm text-ink shadow-hard-xs placeholder:text-ink-soft/75 focus-visible:bg-cream"
                  />
                </div>
                <Button type="submit" variant="default" className="h-12 shrink-0 px-5 font-body text-sm font-bold">
                  {t(ui, "hero_search_btn")}
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {quickChips.map((chip) => (
                    <Link
                      key={chip}
                      href={`/search?q=${encodeURIComponent(chip)}`}
                      className="rounded-base border-2 border-border bg-cream px-3 py-1 font-body text-xs font-bold text-ink shadow-hard-xs transition-colors hover:bg-mustard hover:text-ink-on-accent"
                    >
                      {chip}
                    </Link>
                  ))}
                </div>

                <div data-hero="ctas" className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm">
                    <Link href="/recipes" className="group/hero-cta font-body text-xs font-bold">
                      {t(ui, "cta_recipes")}
                      <Arrow className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover/hero-cta:translate-x-1 rtl:group-hover/hero-cta:-translate-x-1 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onRandom}
                    aria-label={t(ui, "random_aria")}
                    title={t(ui, "random_aria")}
                    className="group font-body text-xs font-medium text-ink-soft hover:text-ink"
                  >
                    <Dices
                      className="h-4 w-4 transition-transform duration-300 group-hover:rotate-180"
                      aria-hidden
                    />
                    <span>{t(ui, "random")}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {featuredRecipe ? (
              <Link
                href={`/recipes/${featuredRecipe.slug}`}
                data-pixel-click
                aria-label={`${t(ui, "see_recipe")}: ${isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}`}
                {...featuredColor.data}
                className={cn(
                  "group/spotlight relative grid min-w-0 overflow-hidden rounded-base border-2 border-border bg-surface text-ink shadow-hard-lg hover-lift-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand sm:grid-cols-2 motion-reduce:transform-none",
                  showMosaic ? "lg:col-span-6" : "lg:col-span-12",
                )}
              >
                <div className="group/spotlight-media relative aspect-[4/3] min-h-52 overflow-hidden bg-[var(--vertical-muted)] sm:aspect-auto sm:min-h-[21rem]">
                  {!featuredImage || isPlaceholderImage(featuredImage) ? (
                    <div className="nb-spec-grid relative flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--vertical-muted)] p-6">
                      <div className="flex size-24 items-center justify-center rounded-base border-2 border-border bg-secondary-background shadow-hard transition-transform duration-300 ease-out group-hover/spotlight:scale-105 motion-reduce:transform-none motion-reduce:transition-none">
                        <Utensils className="h-11 w-11 text-[var(--vertical-primary)]" aria-hidden />
                      </div>
                    </div>
                  ) : isLocalRaster(featuredImage) ? (
                    <Image
                      src={featuredImage}
                      alt={isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                      width={800}
                      height={600}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 560px"
                      fetchPriority="high"
                      loading="eager"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.045] motion-reduce:transform-none motion-reduce:transition-none"
                    />
                  ) : (
                    <img
                      src={featuredImage}
                      alt={isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                      width={800}
                      height={600}
                      fetchPriority="high"
                      loading="eager"
                      decoding="sync"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.045] motion-reduce:transform-none motion-reduce:transition-none"
                    />
                  )}
                  <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-ink/20 via-transparent to-cream/10" />
                  <Badge
                    variant="mustard"
                    className={cn(
                      "absolute start-3 top-3 px-3 py-1 shadow-hard-sm",
                      isFa ? "font-body text-xs font-bold" : "text-[9px] tracking-[0.18em]",
                    )}
                  >
                    {t(ui, "featured_title")}
                  </Badge>
                </div>
                <div className="relative flex min-w-0 flex-col justify-between gap-5 border-t-2 border-border bg-surface p-5 ps-6 sm:border-s-2 sm:border-t-0 sm:p-6 sm:ps-7">
                  <span aria-hidden className={`absolute inset-y-0 start-0 w-2 border-e-2 border-border ${featuredColor.bg}`} />
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Badge
                        variant="vertical"
                        className={cn(
                          "max-w-[70%] px-2.5 py-1",
                          isFa ? "font-body text-[11px] font-bold" : "text-[9px] tracking-[0.16em]",
                        )}
                      >
                        {featuredVertical ? (isFa ? featuredVertical.name_fa : featuredVertical.name_en) : featuredRecipe.category}
                      </Badge>
                      <span
                        dir={isFa ? "rtl" : "ltr"}
                        className={cn(
                          "inline-flex items-center gap-1.5 font-semibold text-ink-soft",
                          isFa ? "font-body text-xs" : "font-mono text-[10px]",
                        )}
                      >
                        <Clock3 className="h-3.5 w-3.5 text-brand-deep" aria-hidden />
                        {formatRecipeDuration(featuredRecipe.prep_min + featuredRecipe.cook_min, isFa)}
                      </span>
                    </div>
                    <h2 dir="auto" className="mt-4 font-display text-2xl font-bold leading-tight text-ink transition-colors group-hover/spotlight:text-brand-deep sm:text-3xl">
                      {isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                    </h2>
                    <p className="body-fa mt-2.5 line-clamp-3 max-w-[60ch] text-sm leading-6 text-ink-soft">
                      {isFa ? featuredRecipe.description_fa : featuredRecipe.description_en}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4">
                    <span
                      className={cn(
                        "font-semibold text-ink-soft",
                        isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-widest",
                      )}
                    >
                      {formatCount(featuredRecipe.variationCount, isFa)} {t(ui, "variations_label")}
                    </span>
                    <span
                      className={cn(
                        "inline-flex min-h-10 items-center gap-2 rounded-base border-2 border-border bg-brand-deep px-4 py-2 font-bold text-surface shadow-hard-xs transition-colors duration-150 group-hover/spotlight:bg-brand",
                        isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-wider",
                      )}
                    >
                      <span>{t(ui, "see_recipe")}</span>
                      <Arrow className="h-4 w-4 transition-transform duration-300 ease-out group-hover/spotlight:translate-x-1.5 rtl:group-hover/spotlight:-translate-x-1.5 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                    </span>
                  </div>
                </div>
              </Link>
            ) : (
              <div data-hero="crumb" className="lg:col-span-6 justify-self-center self-center">
                <PixelCrumb size={150} />
                <p className="mt-3 text-center font-pixel text-[9px] text-ink-soft">CRUMB SAYS HI</p>
              </div>
            )}

            {showMosaic && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
                {heroMosaicItems.slice(0, 4).map((item) => {
                  const v = getVertical(item.verticalId);
                  const vc = getVerticalColor(v?.color ?? "mustard");
                  const title = isFa ? item.titleFa : item.titleEn;
                  const meta = isFa ? item.metaFa : item.metaEn;
                  const verticalLabel = v ? (isFa ? v.name_fa : v.name_en) : item.verticalId;
                  return (
                    <Link
                      key={`${item.kind}:${item.slug}`}
                      href={item.href}
                      {...vc.data}
                      className="group/tile relative flex min-h-[10.5rem] flex-col justify-end overflow-hidden surface-raised bg-ink text-cream hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {!item.image || isPlaceholderImage(item.image) ? (
                        <div className="nb-spec-grid absolute inset-0 flex items-center justify-center bg-[var(--vertical-muted)]">
                          <Utensils className="size-8 text-[var(--vertical-primary)]" aria-hidden />
                        </div>
                      ) : isLocalRaster(item.image) ? (
                        <Image
                          src={item.image}
                          alt={title}
                          width={520}
                          height={340}
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px"
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 motion-reduce:transform-none"
                        />
                      ) : (
                        <img
                          src={item.image}
                          alt={title}
                          width={520}
                          height={340}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 motion-reduce:transform-none"
                        />
                      )}
                      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/50 to-ink/10" />
                      <div className="relative z-10 flex items-center justify-between gap-2 px-3.5 pt-3">
                        <Badge variant="vertical" className="px-2 py-0.5 text-[10px] font-bold">
                          {verticalLabel}
                        </Badge>
                        <span className="rounded-base bg-ink/80 px-2 py-0.5 font-mono text-[9px] font-bold text-cream/90">
                          {item.kind === "article" ? (isFa ? "مقاله" : "LOG") : (isFa ? "دستور" : "RECIPE")}
                        </span>
                      </div>
                      <div className="relative z-10 mt-auto p-3.5">
                        <h3 dir="auto" className="line-clamp-2 font-display text-base font-bold leading-snug text-cream group-hover/tile:text-mustard">
                          {title}
                        </h3>
                        <p className="mt-1 font-body text-[11px] font-medium text-cream/75">{meta}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {heroBelowAd && <AdSlot slot="home_hero_below" ad={heroBelowAd} />}
        </div>
      </section>

      <ContinueStrip />

      {/* ---------------- BYTE vertical portals ---------------- */}
      <section data-reveal aria-label={t(ui, "worlds_title")} className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl font-bold sm:text-3xl">{t(ui, "worlds_title")}</h2>
            <p
              aria-label={t(about, "stats_title")}
              className="font-body text-xs font-medium text-ink-soft"
            >
              {formatCount(stats.families, isFa)} {t(about, "stat_families")} ·{" "}
              {formatCount(stats.variations, isFa)} {t(about, "stat_variations")} ·{" "}
              {formatCount(stats.articles, isFa)} {t(about, "stat_articles")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              const recipeCount = getRecipes(v.id).length;
              const articleCount = getArticles(v.id).length;
              const toolCount = liveTools.filter((tool) => tool.vertical === v.id).length;
              const portalMetric =
                recipeCount > 0
                  ? `${formatCount(recipeCount, isFa)} ${t(ui, "recipes_count")}`
                  : articleCount > 0 && toolCount > 0
                    ? `${formatCount(articleCount, isFa)} ${isFa ? "مقاله" : "articles"}`
                    : toolCount > 0
                      ? `${formatCount(toolCount, isFa)} ${isFa ? "ابزار" : "tools"}`
                      : articleCount > 0
                        ? `${formatCount(articleCount, isFa)} ${isFa ? "مقاله" : "articles"}`
                        : isFa ? "به زودی" : "Soon";
              return (
                <Link
                  key={v.id}
                  href={verticalPageHref(v.id)}
                  {...c.data}
                  className="group isolate relative flex min-h-24 flex-col justify-between overflow-hidden rounded-base border-2 border-border bg-surface p-3.5 ps-4 text-ink shadow-hard transition-colors duration-300 ease-out hover:text-[var(--vertical-text)] focus-visible:text-[var(--vertical-text)] hover-lift"
                >
                  <span
                    aria-hidden
                    style={{ transformOrigin: isFa ? "right center" : "left center" }}
                    className="pointer-events-none absolute inset-0 z-0 scale-x-0 bg-[var(--vertical-primary)] transition-transform duration-300 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
                  />
                  <span aria-hidden className={`absolute inset-y-0 start-0 z-10 w-2 border-e-2 border-border ${c.bg}`} />
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <span className="font-display text-base font-bold sm:text-lg">
                      {isFa ? v.name_fa : v.name_en}
                    </span>
                    <Arrow className="mt-0.5 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 motion-reduce:transform-none" aria-hidden />
                  </div>
                  <p className="relative z-10 mt-3 font-body text-xs font-semibold text-ink-soft transition-colors group-hover:text-current">
                    {portalMetric}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {siteConfig.sections.showPlaylists && <PlaylistShelf slot="home" playlists={playlists} />}
    </div>
  );
}
