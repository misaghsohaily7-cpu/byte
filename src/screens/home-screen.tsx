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
import { ArrowLeft, ArrowRight, CakeSlice, ChefHat, Clock3, Coffee, Croissant, Dices, GlassWater, Salad, Search, Soup, Utensils, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals, verticalPageHref } from "@/lib/vertical-routes";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { Badge } from "@/components/ui/badge";
import type { RecipeCardSummary } from "@/data/types";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { AdSlot } from "@/components/ads/ad-slot";
import { ContinueStrip } from "@/components/retro/continue-strip";
import { PlaylistShelf } from "@/components/retro/playlist-shelf";
import type { HomePortalItem } from "@/lib/homepage-portal";
import type { PublicAdBanner } from "@/lib/repositories/ads";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { DEFAULT_SITE_CONFIG, type SiteConfig } from "@/lib/site-config";

const categoryIcons: Record<string, LucideIcon> = {
  cooking: Soup, coffee: Coffee, pastry: CakeSlice, bakery: Croissant, drinks: GlassWater, health: Salad,
};

const QUICK_SEARCH_CHIPS = {
  fa: ["نان", "پیتزا", "اسپرسو", "مرغ"],
  en: ["Bread", "Pizza", "Espresso", "Chicken"],
} as const;

function isLocalRaster(src: string): boolean {
  return src.startsWith("/") && !src.startsWith("//") && /\.(?:avif|jpe?g|png|webp)(?:[?#]|$)/i.test(src);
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
  const { getRecipes, getVertical, getRandomVariation, getVerticals } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.home as Record<string, string>;
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");

  const verticals = orderVerticals(getVerticals());
  const featuredImage =
    featuredRecipe?.slug === "mexican-chicken-fajitas-mexican-chicken-fajitas" && isPlaceholderImage(featuredRecipe.image)
      ? "/img/mexican-chicken-fajitas-spotlight.webp"
      : featuredRecipe?.image;
  const hasPhoto = Boolean(featuredImage && !isPlaceholderImage(featuredImage) && !/\.svg(?:[?#]|$)/i.test(featuredImage));
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const customChips = isFa ? siteConfig.hero.quickChipsFa : siteConfig.hero.quickChipsEn;
  const quickChips = customChips.length > 0 ? customChips : (isFa ? QUICK_SEARCH_CHIPS.fa : QUICK_SEARCH_CHIPS.en);
  const heroKicker = (isFa ? siteConfig.hero.kickerFa : siteConfig.hero.kickerEn).trim() || t(ui, "kicker");
  const heroTitle = (isFa ? siteConfig.hero.titleFa : siteConfig.hero.titleEn).trim() || t(ui, "hero_title");
  const heroSub = (isFa ? siteConfig.hero.subFa : siteConfig.hero.subEn).trim() || t(ui, "hero_sub");
  const showMosaic = siteConfig.sections.showMosaic && heroMosaicItems.length > 0;

  function onRandom() {
    const pick = getRandomVariation();
    if (!pick) { router.push("/recipes"); return; }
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
        <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
          <div className="kitchen-hero">
            <div data-hero="copy" className="kitchen-copy">
              <p data-hero="kicker">{heroKicker}</p>
              <h1 data-hero="title">{heroTitle}</h1>
              <p data-hero="sub">{heroSub}</p>
              <form onSubmit={onHeroSearch} className="dish-search" role="search">
                <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t(UI.search, "placeholder")} aria-label={t(UI.search, "input_aria")} />
                <button type="submit" aria-label={t(ui, "hero_search_btn")}><Search aria-hidden /></button>
              </form>
              <div className="flex flex-wrap gap-2">
                {quickChips.map(chip => <Link key={chip} href={"/search?q="+encodeURIComponent(chip)} className="rounded-full bg-surface px-3 py-1.5 text-sm text-ink-soft hover:text-brand-deep">{chip}</Link>)}
              </div>
              <div className="kitchen-links" data-hero="ctas">
                <Link href="/recipes?time=30"><Clock3 aria-hidden />{t(ui, "quick")}</Link>
                <button type="button" onClick={onRandom} aria-label={t(ui, "random_aria")}><Dices aria-hidden />{t(ui, "random")}</button>
              </div>
            </div>
            <div className="kitchen-photo">
              <img src={hasPhoto ? featuredImage : "/img/mexican-chicken-fajitas-spotlight.webp"} alt="" fetchPriority="high" loading="eager" />
              {featuredRecipe && hasPhoto && <Link href={"/recipes/"+featuredRecipe.slug} className="dish-caption">
                <small>{t(ui, "featured_title")} · {formatRecipeDuration(featuredRecipe.prep_min + featuredRecipe.cook_min, isFa)}</small>
                <strong>{isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}</strong><Arrow aria-hidden />
              </Link>}
            </div>
          </div>
          {featuredRecipe && !hasPhoto && <Link className="inline-flex items-center gap-2 font-bold text-brand-deep" href={"/recipes/"+featuredRecipe.slug}>
            {t(ui, "featured_title")} · {isFa ? featuredRecipe.title_fa : featuredRecipe.title_en}<Arrow aria-hidden />
          </Link>}

            {showMosaic && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
          {heroBelowAd && <AdSlot slot="home_hero_below" ad={heroBelowAd} />}
        </div>
      </section>

      <ContinueStrip />

      <section className="kitchen-categories mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold sm:text-2xl">{t(ui, "worlds_title")}</h2>
          <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand-deep" href="/recipes">
            {t(ui, "cta_recipes")}<Arrow size={18} aria-hidden />
          </Link>
        </div>
        <div className="category-list">
          {verticals.map((v) => {
            const Icon = categoryIcons[v.id] ?? ChefHat;
            const cover = getRecipes(v.id).find((item) => item.slug !== featuredRecipe?.slug && !isPlaceholderImage(item.image));
            return (
              <Link key={v.id} href={verticalPageHref(v.id)} {...getVerticalColor(v.color).data}>
                {cover ? <img src={cover.image} alt="" loading="lazy" /> : <Icon aria-hidden />}
                {isFa ? v.name_fa : v.name_en}
              </Link>
            );
          })}
        </div>
      </section>
      {siteConfig.sections.showPlaylists && <PlaylistShelf slot="home" playlists={playlists} />}
    </div>
  );
}
