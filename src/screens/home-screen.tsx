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
import {
  ArrowLeft,
  ArrowRight,
  CakeSlice,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  CookingPot,
  Dices,
  GlassWater,
  Salad,
  Search,
  Wheat,
} from "lucide-react";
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
import { isLocalRaster } from "@/lib/placeholder-image";

const QUICK_SEARCH_CHIPS = {
  fa: ["نان", "پیتزا", "اسپرسو", "مرغ"],
  en: ["Bread", "Pizza", "Espresso", "Chicken"],
} as const;

const VERTICAL_ICONS = {
  cooking: CookingPot,
  coffee: Coffee,
  bakery: Wheat,
  pastry: CakeSlice,
  drinks: GlassWater,
  health: Salad,
} as const;

type HeroSlide = {
  key: string;
  href: string;
  title: string;
  description: string;
  image: string;
  verticalId: string;
  verticalColor: string;
  verticalLabel: string;
  badgeLabel: string;
  metricLabel: string;
  subLabel: string;
  ctaLabel: string;
  kind: "recipe" | "article" | "playlist";
  slug: string;
  isFeatured: boolean;
};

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
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);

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
            badgeLabel: isFa ? "برگزیده" : "PLAYLIST",
            kindLabel: isFa ? "مجموعه" : "COLLECTION",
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
  const PrevIcon = isFa ? ChevronRight : ChevronLeft;
  const NextIcon = isFa ? ChevronLeft : ChevronRight;

  const heroSlides: HeroSlide[] = [
    ...(featuredRecipe && featuredImage
      ? [
          {
            key: `featured:${featuredRecipe.slug}`,
            href: `/recipes/${featuredRecipe.slug}`,
            title: isFa ? featuredRecipe.title_fa : featuredRecipe.title_en,
            description: isFa ? featuredRecipe.description_fa : featuredRecipe.description_en,
            image: featuredImage,
            verticalId: featuredRecipe.vertical,
            verticalColor: featuredVertical?.color ?? "mustard",
            verticalLabel: featuredVertical
              ? isFa
                ? featuredVertical.name_fa
                : featuredVertical.name_en
              : featuredRecipe.category,
            badgeLabel: heroSpotlightBadge,
            metricLabel: formatRecipeDuration(featuredRecipe.prep_min + featuredRecipe.cook_min, isFa),
            subLabel: `${formatCount(featuredRecipe.variationCount, isFa)} ${t(ui, "variations_label")}`,
            ctaLabel: t(ui, "see_recipe"),
            kind: "recipe" as const,
            slug: featuredRecipe.slug,
            isFeatured: true,
          },
        ]
      : []),
    ...sideShowcaseItems.map((item) => {
      const v = getVertical(item.verticalId);
      return {
        key: item.key,
        href: item.href,
        title: item.title,
        description: heroSub,
        image: resolveFoodImage(item.image, {
          verticalId: item.verticalId,
          kind: item.kind,
          slug: item.slug,
        }),
        verticalId: item.verticalId,
        verticalColor: v?.color ?? "mustard",
        verticalLabel: item.badgeLabel,
        badgeLabel: item.kindLabel,
        metricLabel: item.meta,
        subLabel: item.meta,
        ctaLabel: isFa ? "مشاهده" : "Explore",
        kind: item.kind,
        slug: item.slug,
        isFeatured: false,
      };
    }),
  ];

  const safeHeroIdx = heroSlides.length > 0 ? activeHeroIdx % heroSlides.length : 0;
  const primaryHeroSlide = heroSlides[0];
  const mobileActiveSlide = heroSlides[safeHeroIdx] ?? primaryHeroSlide;

  function stepHero(delta: number) {
    if (heroSlides.length <= 1) return;
    setActiveHeroIdx((prev) => (prev + delta + heroSlides.length) % heroSlides.length);
  }

  function renderHeroStage(slide: HeroSlide, className?: string, eager = true) {
    const color = getVerticalColor(slide.verticalColor);
    return (
      <div className={cn("byte-lift-shell byte-lift-lg min-w-0", className)}>
        <span aria-hidden className="byte-lift-shadow" />
        <div
          data-pixel-click
          {...color.data}
          className="byte-lift-face group/spotlight relative flex min-h-[24rem] h-full w-full min-w-0 flex-col justify-between overflow-hidden rounded-base border-2 border-border bg-panel-dark text-panel-text sm:min-h-[27rem] lg:min-h-[30rem]"
        >
        <Link
          href={slide.href}
          aria-label={`${slide.ctaLabel}: ${slide.title}`}
          className="absolute inset-0 z-10 rounded-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand"
        />

        {isLocalRaster(slide.image) ? (
          <Image
            src={slide.image}
            alt={slide.title}
            width={1280}
            height={720}
            sizes="(max-width: 1024px) 100vw, 740px"
            fetchPriority={eager ? "high" : "auto"}
            loading={eager ? "eager" : "lazy"}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.035] motion-reduce:transform-none motion-reduce:transition-none"
          />
        ) : (
          <img
            src={slide.image}
            alt={slide.title}
            width={1280}
            height={720}
            fetchPriority={eager ? "high" : "auto"}
            loading={eager ? "eager" : "lazy"}
            decoding={eager ? "sync" : "async"}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/spotlight:scale-[1.035] motion-reduce:transform-none motion-reduce:transition-none"
          />
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-panel-dark/92 via-panel-dark/45 to-panel-dark/10"
        />

        <div className="pointer-events-none relative z-20 flex flex-wrap items-center justify-between gap-2 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="mustard"
              className={cn(
                "px-3 py-1 shadow-hard-sm",
                isFa ? "font-body text-xs font-bold" : "text-[10px] tracking-[0.18em]",
              )}
            >
              {slide.badgeLabel}
            </Badge>
            <Badge
              variant="vertical"
              className={cn(
                "px-2.5 py-1 shadow-hard-xs",
                isFa ? "font-body text-[11px] font-bold" : "text-[9px] tracking-[0.16em]",
              )}
            >
              {slide.verticalLabel}
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            {slide.metricLabel && (
              <span
                dir={isFa ? "rtl" : "ltr"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-base border border-panel-text/25 bg-panel-dark/85 px-2.5 py-1 font-semibold text-panel-text",
                  isFa ? "font-body text-xs" : "font-mono text-[10px]",
                )}
              >
                <Clock3 className="h-3.5 w-3.5 text-mustard" aria-hidden />
                {slide.metricLabel}
              </span>
            )}
            {heroSlides.length > 1 && (
              <div className="pointer-events-auto flex items-center gap-1 lg:hidden">
                <button
                  type="button"
                  onClick={() => stepHero(-1)}
                  aria-label={isFa ? "اسلاید قبلی" : "Previous slide"}
                  className="inline-flex !min-h-9 size-9 cursor-pointer items-center justify-center rounded-base border border-panel-text/30 bg-panel-dark/85 text-panel-text transition-colors hover:bg-mustard hover:text-ink-on-accent sm:size-10"
                >
                  <PrevIcon className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => stepHero(1)}
                  aria-label={isFa ? "اسلاید بعدی" : "Next slide"}
                  className="inline-flex !min-h-9 size-9 cursor-pointer items-center justify-center rounded-base border border-panel-text/30 bg-panel-dark/85 text-panel-text transition-colors hover:bg-mustard hover:text-ink-on-accent sm:size-10"
                >
                  <NextIcon className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-none relative z-20 mt-auto min-w-0 max-w-full space-y-2.5 p-4 sm:space-y-3 sm:p-6">
          <h2
            dir="auto"
            className="max-w-[26ch] break-words font-display text-2xl font-bold leading-tight text-panel-text transition-colors group-hover/spotlight:text-mustard sm:text-3xl lg:text-4xl"
          >
            {slide.title}
          </h2>
          <p className="body-fa line-clamp-2 max-w-[60ch] text-sm leading-6 text-panel-text/90 sm:text-base">
            {slide.description}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <span
              className={cn(
                "font-semibold text-panel-text/85",
                isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-widest",
              )}
            >
              {slide.subLabel}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                asChild
                variant="default"
                className={cn(
                  "pointer-events-auto px-5 group-hover/spotlight:bg-brand",
                  isFa ? "font-body text-xs font-bold normal-case tracking-normal sm:text-sm" : "font-mono text-xs font-bold uppercase tracking-wider",
                )}
              >
                <Link href={slide.href}>
                  <span>{slide.ctaLabel}</span>
                  <Arrow
                    className="h-4 w-4 transition-transform duration-100 group-hover/spotlight:translate-x-0.5 rtl:group-hover/spotlight:-translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
                    aria-hidden
                  />
                </Link>
              </Button>
            </div>
          </div>
        </div>
        </div>
      </div>
    );
  }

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
    <div className="flex min-w-0 max-w-full flex-1 flex-col overflow-x-clip">
      {/* ---------------- 1. Clear site introduction FIRST (above the fold on mobile & desktop) ---------------- */}
      <section className="overflow-x-clip bg-cream">
        <div className="mx-auto w-full max-w-6xl px-3 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-4">
          <div
            data-hero="copy"
            className="relative grid min-w-0 max-w-full gap-4 overflow-hidden rounded-base border-2 border-border bg-surface p-4 ps-5 shadow-hard sm:gap-5 sm:p-6 sm:ps-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center"
          >
            <span aria-hidden className="absolute inset-y-0 start-0 w-2 border-e-2 border-border bg-brand" />
            <div className="min-w-0">
              <p
                data-hero="kicker"
                className={cn(
                  "mb-1.5 font-bold text-brand-deep sm:mb-2",
                  isFa ? "font-body text-xs" : "font-mono text-xs uppercase tracking-[0.22em]",
                )}
              >
                {heroKicker}
              </p>
              <h1 data-hero="title" className="font-display text-2xl font-extrabold leading-[1.24] text-ink sm:text-3xl sm:leading-[1.18]">
                {heroTitle}
              </h1>
              <p data-hero="sub" className="body-fa mt-2 max-w-[58ch] text-sm leading-6 text-ink-soft sm:text-base sm:leading-7">
                {heroSub}
              </p>
            </div>

            <div className="min-w-0 space-y-3">
              <form onSubmit={onHeroSearch} role="search" className="flex min-w-0 items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 start-2.5 size-4 -translate-y-1/2 text-ink-soft sm:start-3" aria-hidden />
                  <Input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={t(ui, "hero_search_ph")}
                    aria-label={t(ui, "hero_search_ph")}
                    className="h-11 min-w-0 border-2 border-border bg-surface-dim ps-8 pe-2.5 font-body text-sm text-ink shadow-hard-xs placeholder:text-xs placeholder:text-ink-soft/75 focus-visible:bg-surface sm:h-12 sm:ps-10 sm:pe-3 sm:placeholder:text-sm"
                  />
                </div>
                <Button
                  type="submit"
                  variant="default"
                  className={cn(
                    "h-11 shrink-0 px-3 sm:h-12 sm:px-5",
                    isFa ? "font-body text-xs font-bold normal-case tracking-normal sm:text-sm" : "font-mono text-xs font-bold uppercase tracking-wider",
                  )}
                >
                  {t(ui, "hero_search_btn")}
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {quickChips.map((chip) => (
                    <Button
                      key={chip}
                      asChild
                      variant="secondary"
                      size="xs"
                      className="font-body text-xs font-bold normal-case tracking-normal text-ink hover:bg-mustard hover:text-ink-on-accent"
                    >
                      <Link href={`/search?q=${encodeURIComponent(chip)}`}>
                        {chip}
                      </Link>
                    </Button>
                  ))}
                </div>

                <div data-hero="ctas" className="flex flex-wrap items-center gap-2">
                  <Button
                    asChild
                    variant="default"
                    size="sm"
                    className={cn(
                      "group/hero-cta",
                      isFa ? "font-body text-xs font-bold normal-case tracking-normal" : "font-mono text-[11px] font-bold uppercase tracking-wider",
                    )}
                  >
                    <Link href="/recipes">
                      {t(ui, "cta_recipes")}
                      <Arrow className="h-3.5 w-3.5 transition-transform duration-100 group-hover/hero-cta:translate-x-0.5 rtl:group-hover/hero-cta:-translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none" aria-hidden />
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="neutral"
                    size="sm"
                    onClick={onRandom}
                    aria-label={t(ui, "random_aria")}
                    title={t(ui, "random_aria")}
                    className={cn(
                      "group text-ink",
                      isFa ? "font-body text-xs font-bold normal-case tracking-normal" : "font-mono text-[11px] font-bold uppercase tracking-wider",
                    )}
                  >
                    <Dices
                      className="h-4 w-4 transition-transform duration-150 group-hover:rotate-180 motion-reduce:transform-none"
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

      {/* ---------------- 2. Featured recipe spotlight mosaic ---------------- */}
      <section className="overflow-x-clip bg-cream">
        <div className="mx-auto w-full max-w-6xl space-y-3.5 px-3 pt-1 pb-5 sm:space-y-5 sm:px-6 sm:pt-2 sm:pb-6">
          <div className="grid min-w-0 max-w-full grid-cols-1 gap-3.5 sm:gap-4 lg:grid-cols-12">
            {primaryHeroSlide ? (
              safeHeroIdx === 0 || !mobileActiveSlide ? (
                renderHeroStage(
                  primaryHeroSlide,
                  hasSideVisuals ? "lg:col-span-7" : "lg:col-span-12",
                  true,
                )
              ) : (
                <>
                  {renderHeroStage(mobileActiveSlide, "lg:hidden", true)}
                  {renderHeroStage(
                    primaryHeroSlide,
                    cn("hidden lg:flex", hasSideVisuals ? "lg:col-span-7" : "lg:col-span-12"),
                    true,
                  )}
                </>
              )
            ) : (
              <div data-hero="crumb" className="lg:col-span-7 flex min-w-0 flex-col items-center justify-center rounded-base border-2 border-border bg-surface p-6 shadow-hard">
                <PixelCrumb size={140} />
                <p className="mt-3 text-center font-body text-xs font-semibold text-ink-soft">
                  {isFa ? "به آشپزخانهٔ بایت خوش آمدید" : "Welcome to BYTE kitchen"}
                </p>
              </div>
            )}

            {/* Mobile/Tablet compact 4-pick switcher (strictly contained inside margins) */}
            {heroSlides.length > 1 && (
              <div
                role="tablist"
                aria-label={isFa ? "پیشنهادهای برگزیده" : "Featured highlights"}
                className="grid min-w-0 max-w-full grid-cols-2 gap-2 sm:grid-cols-4 lg:hidden"
              >
                {heroSlides.map((slide, idx) => {
                  const selected = idx === safeHeroIdx;
                  const sc = getVerticalColor(slide.verticalColor);
                  return (
                    <button
                      key={slide.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveHeroIdx(idx)}
                      {...sc.data}
                      className={cn(
                        "flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-base border-2 border-s-4 border-s-[var(--vertical-primary)] p-1.5 text-start transition-colors",
                        selected
                          ? "border-border bg-surface text-ink shadow-hard-sm ring-2 ring-[var(--vertical-primary)]/35"
                          : "border-border/60 bg-surface-dim text-ink-soft hover:border-border hover:bg-surface hover:text-ink",
                      )}
                    >
                      <img
                        src={slide.image}
                        alt=""
                        width={40}
                        height={40}
                        loading="lazy"
                        className="size-10 shrink-0 rounded-base border border-border object-cover"
                      />
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <span className="flex items-center gap-1 text-[10px] font-bold text-brand-deep">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-full bg-[var(--vertical-primary)]"
                          />
                          <span className="truncate">{slide.verticalLabel}</span>
                        </span>
                        <p className="line-clamp-1 font-display text-xs font-bold text-ink">
                          {slide.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {hasSideVisuals && (
              <div className="hidden min-w-0 gap-3 sm:gap-4 lg:col-span-5 lg:grid lg:grid-cols-2">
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
                    <div
                      key={item.key}
                      className={cn(
                        "byte-lift-shell min-w-0",
                        isWide
                          ? "col-span-2 min-h-[12.5rem] lg:min-h-[14.5rem]"
                          : "min-h-[11rem] lg:min-h-[14.5rem]",
                      )}
                    >
                      <span aria-hidden className="byte-lift-shadow" />
                      <Link
                        href={item.href}
                        {...vc.data}
                        className="byte-lift-face group/tile relative flex h-full w-full flex-col justify-end overflow-hidden surface-flat bg-panel-dark text-panel-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                      {isLocalRaster(resolvedSideImage) ? (
                        <Image
                          src={resolvedSideImage}
                          alt={item.title}
                          width={720}
                          height={460}
                          sizes={isWide ? "(max-width: 1024px) 100vw, 520px" : "(max-width: 1024px) 50vw, 260px"}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
                        />
                      ) : (
                        <img
                          src={resolvedSideImage}
                          alt={item.title}
                          width={720}
                          height={460}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover/tile:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
                        />
                      )}
                      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-panel-dark/95 via-panel-dark/50 to-panel-dark/10" />
                      <div className="relative z-10 flex items-center justify-between gap-2 px-3 pt-3 sm:px-4">
                        <Badge variant="vertical" className="px-2 py-0.5 text-[10px] font-bold">
                          {item.badgeLabel}
                        </Badge>
                        <span className="rounded-base bg-panel-dark/85 px-2 py-0.5 font-mono text-[9px] font-bold text-panel-text/90">
                          {item.kindLabel}
                        </span>
                      </div>
                      <div className="relative z-10 mt-auto p-3 sm:p-4">
                        <h3 dir="auto" className={cn("line-clamp-2 font-display font-bold leading-snug text-panel-text transition-colors group-hover/tile:text-mustard", isWide ? "text-base sm:text-xl" : "text-sm sm:text-base")}>
                          {item.title}
                        </h3>
                        <p className="mt-1 font-body text-[11px] font-medium text-panel-text/80">{item.meta}</p>
                      </div>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {heroBelowAd && <AdSlot slot="home_hero_below" ad={heroBelowAd} />}
        </div>
      </section>

      {/* ---------------- BYTE vertical portals ---------------- */}
      <section data-reveal aria-label={t(ui, "worlds_title")} className="bg-cream cv-auto">
        <div className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
            <h2 className="flex items-center gap-2.5 font-display text-xl font-bold sm:text-3xl">
              <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
              {t(ui, "worlds_title")}
            </h2>
            <p
              aria-label={t(about, "stats_title")}
              className="rounded-base border border-line bg-surface px-3 py-1 font-body text-xs font-semibold text-ink-soft"
            >
              {formatCount(stats.families, isFa)} {t(about, "stat_families")} ·{" "}
              {formatCount(stats.variations, isFa)} {t(about, "stat_variations")} ·{" "}
              {formatCount(stats.articles, isFa)} {t(about, "stat_articles")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              const VerticalIcon = VERTICAL_ICONS[v.id as keyof typeof VERTICAL_ICONS] ?? CookingPot;
              const recipeCount = getRecipes(v.id).length;
              const articleCount = getArticles(v.id).length;
              const toolCount = liveTools.filter((tool) => tool.vertical === v.id).length;
              const metricsList: string[] = [];
              if (recipeCount > 0) metricsList.push(`${formatCount(recipeCount, isFa)} ${t(ui, "recipes_count")}`);
              if (toolCount > 0) metricsList.push(`${formatCount(toolCount, isFa)} ${isFa ? "ابزار" : "tools"}`);
              if (articleCount > 0) metricsList.push(`${formatCount(articleCount, isFa)} ${isFa ? "مقاله" : "articles"}`);
              const portalMetrics = metricsList.length > 0 ? metricsList.slice(0, 2) : [isFa ? "به زودی" : "Soon"];
              const tagline = (isFa ? v.tagline_fa : v.tagline_en)?.trim();
              return (
                <div key={v.id} className="byte-lift-shell group min-w-0">
                  <span aria-hidden className="byte-lift-shadow" />
                  <Link
                    href={verticalPageHref(v.id)}
                    {...c.data}
                    className="byte-lift-face relative flex h-full min-h-[10.5rem] flex-col overflow-hidden rounded-base border-2 border-border bg-surface text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:min-h-[11.5rem]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b-2 border-border bg-[var(--vertical-primary)] px-3.5 py-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-surface text-ink shadow-hard-xs transition-transform duration-100 group-hover:scale-105 motion-reduce:transform-none">
                        <VerticalIcon className="size-5" aria-hidden />
                      </span>
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-base border border-border bg-surface text-ink transition-transform duration-100 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 motion-reduce:transform-none">
                        <Arrow className="size-3.5" aria-hidden />
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                      <div>
                        <h3 className="font-display text-base font-extrabold leading-snug text-ink transition-colors duration-100 group-hover:text-brand-deep sm:text-lg">
                          {isFa ? v.name_fa : v.name_en}
                        </h3>
                        {tagline && (
                          <p className="mt-1 line-clamp-2 font-body text-[11px] leading-5 text-ink-soft">
                            {tagline}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                        {portalMetrics.map((metric) => (
                          <span
                            key={metric}
                            className="inline-flex items-center rounded-base border border-line bg-surface-dim px-2 py-0.5 font-body text-[11px] font-bold text-ink"
                          >
                            {metric}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <ContinueStrip />

      {siteConfig.sections.showPlaylists && <PlaylistShelf slot="home" playlists={playlists} />}
    </div>
  );
}
