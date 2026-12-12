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
import { ArrowLeft, ArrowRight, Clock3, Dices, Search } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";
import { resolveFoodImage } from "@/lib/fallback-food-image";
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
  const featuredImage = featuredRecipe
    ? resolveFoodImage(featuredRecipe.image, {
        verticalId: featuredRecipe.vertical,
        kind: "recipe",
        slug: featuredRecipe.slug,
      })
    : undefined;
  const featuredVertical = featuredRecipe ? getVertical(featuredRecipe.vertical) : undefined;
  const featuredColor = getVerticalColor(featuredVertical?.color ?? "mustard");
  const stats = getDataStats();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const customChips = isFa ? siteConfig.hero.quickChipsFa : siteConfig.hero.quickChipsEn;
  const quickChips = customChips.length > 0 ? customChips : (isFa ? QUICK_SEARCH_CHIPS.fa : QUICK_SEARCH_CHIPS.en);
  const heroKicker = (isFa ? siteConfig.hero.kickerFa : siteConfig.hero.kickerEn).trim() || t(ui, "kicker");
  const heroTitle = (isFa ? siteConfig.hero.titleFa : siteConfig.hero.titleEn).trim() || t(ui, "hero_title");
  const heroSub = (isFa ? siteConfig.hero.subFa : siteConfig.hero.subEn).trim() || t(ui, "hero_sub");
  const heroSpotlightBadge =
    (isFa ? siteConfig.hero.featuredBadgeFa : siteConfig.hero.featuredBadgeEn).trim() ||
    t(ui, "featured_title");
  const showMosaic = siteConfig.sections.showMosaic;
  const sideShowcaseItems = [
    ...(siteConfig.sections.showPlaylists && playlists.length > 0
      ? [
          {
            key: `playlist:${playlists[0].slug}`,
            href: `/playlists/${playlists[0].slug}`,
            title: isFa ? playlists[0].titleFa : playlists[0].titleEn,
            meta: isFa
              ? `${formatCount(playlists[0].recipeCount + playlists[0].articleCount + playlists[0].productCount, true)} مورد`
              : `${playlists[0].recipeCount + playlists[0].articleCount + playlists[0].productCount} items`,
            image: playlists[0].coverImage ?? "",
            verticalId: playlists[0].placements[0]?.verticalId ?? "mustard",
            badgeLabel: isFa ? "مجموعه" : "PLAYLIST",
            kindLabel: isFa ? "پلی‌لیست" : "COLLECTION",
            kind: "playlist" as const,
            slug: playlists[0].slug,
          },
        ]
      : []),
    ...(showMosaic
      ? heroMosaicItems.map((item) => {
          const v = getVertical(item.verticalId);
          return {
            key: `${item.kind}:${item.slug}`,
            href: item.href,
            title: isFa ? item.titleFa : item.titleEn,
            meta: isFa ? item.metaFa : item.metaEn,
            image: item.image,
            verticalId: item.verticalId,
            badgeLabel: v ? (isFa ? v.name_fa : v.name_en) : item.verticalId,
            kindLabel: item.kind === "article" ? (isFa ? "مقاله" : "LOG") : (isFa ? "دستور" : "RECIPE"),
            kind: item.kind,
            slug: item.slug,
          };
        })
      : []),
  ].slice(0, 3);
  const hasSideVisuals = sideShowcaseItems.length > 0;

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
      {/* ---------------- hero visual mosaic (featured recipe + 2-3 visual cards) ---------------- */}
      <section className="bg-cream">
        <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-7">
          <div className="grid gap-4 lg:grid-cols-12">
            {featuredRecipe ? (
              <Link
                href={`/recipes/${featuredRecipe.slug}`}
                data-pixel-click
                aria-label={`${t(ui, "see_recipe")}: ${isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}`}
                {...featuredColor.data}
                className={cn(
                  "group/spotlight relative flex min-h-[22rem] w-full min-w-0 flex-col justify-between overflow-hidden rounded-base border-2 border-border bg-ink text-cream shadow-hard-lg hover-lift-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand sm:min-h-[26rem] lg:min-h-[30rem] motion-reduce:transform-none",
                  hasSideVisuals ? "lg:col-span-7" : "lg:col-span-12",
                )}
              >
                {featuredImage && isLocalRaster(featuredImage) ? (
                  <Image
                    src={featuredImage}
                    alt={isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                    width={1280}
                    height={720}
                    sizes="(max-width: 1024px) 100vw, 740px"
                    fetchPriority="high"
                    loading="eager"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.035] motion-reduce:transform-none motion-reduce:transition-none"
                  />
                ) : (
                  <img
                    src={featuredImage ?? ""}
                    alt={isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                    width={1280}
                    height={720}
                    fetchPriority="high"
                    loading="eager"
                    decoding="sync"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.035] motion-reduce:transform-none motion-reduce:transition-none"
                  />
                )}
                <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/50 to-ink/15" />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-4 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="mustard"
                      className={cn(
                        "px-3 py-1 shadow-hard-sm",
                        isFa ? "font-body text-xs font-bold" : "text-[10px] tracking-[0.18em]",
                      )}
                    >
                      {heroSpotlightBadge}
                    </Badge>
                    <Badge
                      variant="vertical"
                      className={cn(
                        "px-2.5 py-1 shadow-hard-xs",
                        isFa ? "font-body text-[11px] font-bold" : "text-[9px] tracking-[0.16em]",
                      )}
                    >
                      {featuredVertical ? (isFa ? featuredVertical.name_fa : featuredVertical.name_en) : featuredRecipe.category}
                    </Badge>
                  </div>
                  <span
                    dir={isFa ? "rtl" : "ltr"}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-base border border-cream/25 bg-ink/80 px-2.5 py-1 font-semibold text-cream",
                      isFa ? "font-body text-xs" : "font-mono text-[10px]",
                    )}
                  >
                    <Clock3 className="h-3.5 w-3.5 text-mustard" aria-hidden />
                    {formatRecipeDuration(featuredRecipe.prep_min + featuredRecipe.cook_min, isFa)}
                  </span>
                </div>

                <div className="relative z-10 mt-auto space-y-3 p-4 sm:p-6">
                  <h2 dir="auto" className="max-w-[26ch] font-display text-2xl font-bold leading-tight text-cream transition-colors group-hover/spotlight:text-mustard sm:text-3xl lg:text-4xl">
                    {isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}
                  </h2>
                  <p className="body-fa line-clamp-2 max-w-[60ch] text-sm leading-6 text-cream/90 sm:text-base">
                    {isFa ? featuredRecipe.description_fa : featuredRecipe.description_en}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span
                      className={cn(
                        "font-semibold text-cream/85",
                        isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-widest",
                      )}
                    >
                      {formatCount(featuredRecipe.variationCount, isFa)} {t(ui, "variations_label")}
                    </span>
                    <span
                      className={cn(
                        "inline-flex min-h-11 items-center gap-2 rounded-base border-2 border-border bg-brand-deep px-5 py-2.5 font-bold text-surface shadow-hard-sm transition-colors duration-150 group-hover/spotlight:bg-brand",
                        isFa ? "font-body text-xs sm:text-sm" : "font-mono text-xs uppercase tracking-wider",
                      )}
                    >
                      <span>{t(ui, "see_recipe")}</span>
                      <Arrow className="h-4 w-4 transition-transform duration-300 ease-out group-hover/spotlight:translate-x-1.5 rtl:group-hover/spotlight:-translate-x-1.5 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                    </span>
                  </div>
                </div>
              </Link>
            ) : (
              <div data-hero="crumb" className="lg:col-span-7 flex flex-col items-center justify-center rounded-base border-2 border-border bg-surface p-6 shadow-hard">
                <PixelCrumb size={140} />
                <p className="mt-3 text-center font-pixel text-[9px] text-ink-soft">CRUMB SAYS HI</p>
              </div>
            )}

            {hasSideVisuals && (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-5">
                {sideShowcaseItems.map((item, idx) => {
                  const v = getVertical(item.verticalId);
                  const vc = getVerticalColor(v?.color ?? "mustard");
                  const isWide = idx === 0 && sideShowcaseItems.length !== 2;
                  const resolvedSideImage = resolveFoodImage(item.image, {
                    verticalId: item.verticalId,
                    kind: item.kind,
                    slug: item.slug,
                  });
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      {...vc.data}
                      className={cn(
                        "group/tile relative flex flex-col justify-end overflow-hidden surface-raised bg-ink text-cream hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                        isWide
                          ? "col-span-2 min-h-[12.5rem] lg:min-h-[14.5rem]"
                          : "min-h-[11rem] lg:min-h-[14.5rem]",
                      )}
                    >
                      {isLocalRaster(resolvedSideImage) ? (
                        <Image
                          src={resolvedSideImage}
                          alt={item.title}
                          width={720}
                          height={460}
                          sizes={isWide ? "(max-width: 1024px) 100vw, 520px" : "(max-width: 1024px) 50vw, 260px"}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 motion-reduce:transform-none"
                        />
                      ) : (
                        <img
                          src={resolvedSideImage}
                          alt={item.title}
                          width={720}
                          height={460}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 motion-reduce:transform-none"
                        />
                      )}
                      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/45 to-ink/10" />
                      <div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-3 sm:px-4">
                        <Badge variant="vertical" className="px-2 py-0.5 text-[10px] font-bold">
                          {item.badgeLabel}
                        </Badge>
                        <span className="rounded-base bg-ink/80 px-2 py-0.5 font-mono text-[9px] font-bold text-cream/90">
                          {item.kindLabel}
                        </span>
                      </div>
                      <div className="relative z-10 mt-auto p-3 sm:p-4">
                        <h3 dir="auto" className={cn("line-clamp-2 font-display font-bold leading-snug text-cream group-hover/tile:text-mustard", isWide ? "text-base sm:text-xl" : "text-sm sm:text-base")}>
                          {item.title}
                        </h3>
                        <p className="mt-1 font-body text-[11px] font-medium text-cream/80">{item.meta}</p>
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

      {/* ---------------- BYTE vertical portals ---------------- */}
      <section data-reveal aria-label={t(ui, "worlds_title")} className="bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-9">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3 sm:mb-5">
            <h2 className="flex items-center gap-2.5 font-display text-xl font-bold sm:text-3xl">
              <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
              {t(ui, "worlds_title")}
            </h2>
            <p
              aria-label={t(about, "stats_title")}
              className="font-body text-xs font-medium text-ink-soft"
            >
              {formatCount(stats.families, isFa)} {t(about, "stat_families")} ·{" "}
              {formatCount(stats.variations, isFa)} {t(about, "stat_variations")} ·{" "}
              {formatCount(stats.articles, isFa)} {t(about, "stat_articles")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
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
                  className="group relative flex min-h-[4.75rem] flex-col justify-between overflow-hidden rounded-base border-2 border-border bg-[var(--vertical-primary)] p-3.5 text-[var(--vertical-text)] shadow-hard hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-24 sm:p-4"
                >
                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <span className="font-display text-base font-bold sm:text-lg">
                      {isFa ? v.name_fa : v.name_en}
                    </span>
                    <Arrow className="mt-0.5 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 motion-reduce:transform-none" aria-hidden />
                  </div>
                  <p className="relative z-10 mt-3 font-body text-xs font-semibold text-current/85">
                    {portalMetric}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- search & welcome command strip ---------------- */}
      <section className="bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
          <div
            data-hero="copy"
            className="relative grid gap-4 overflow-hidden rounded-base border-2 border-border bg-surface p-4 ps-5 shadow-hard sm:gap-5 sm:p-6 sm:ps-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center"
          >
            <span aria-hidden className="absolute inset-y-0 start-0 w-2 border-e-2 border-border bg-brand" />
            <div>
              <p
                data-hero="kicker"
                className={cn(
                  "mb-1.5 font-semibold text-brand-deep sm:mb-2",
                  isFa ? "font-body text-xs" : "font-mono text-xs uppercase tracking-[0.22em]",
                )}
              >
                {heroKicker}
              </p>
              <h1 data-hero="title" className="font-display text-2xl font-bold leading-[1.2] sm:text-3xl sm:leading-[1.16]">
                {heroTitle}
              </h1>
              <p data-hero="sub" className="body-fa mt-2 max-w-[58ch] text-sm leading-6 text-ink-soft sm:text-base sm:leading-7">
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
        </div>
      </section>

      <ContinueStrip />

      {siteConfig.sections.showPlaylists && <PlaylistShelf slot="home" playlists={playlists} />}
    </div>
  );
}
