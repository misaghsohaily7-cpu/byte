"use client";

/**
 * Homepage discovery sections appended after the main hero. The spotlight
 * itself lives in HomeScreen; this component renders the Zoomg-style 2-column
 * portal feed + sticky sidebar rail alongside category tabs, shop, tools, and about.
 */

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, Clock3, Play } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ProductCard } from "@/components/retro/product-card";
import { HomeCardRail } from "@/components/retro/home-card-rail";
import { ByteCard, ByteCardPhotoPill, ToolCard } from "@/components/retro/byte-card";
import { ArticleTypeBadge } from "@/components/retro/article-type-badge";
import { TagChip } from "@/components/retro/tag-chip";
import { resolvePrimaryArticleType } from "@/lib/article-types";
import { verticalPageHref } from "@/lib/vertical-routes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { AdSlot } from "@/components/ads/ad-slot";
import { OCCASION_FALLBACK_IMAGES, resolveFoodImage } from "@/lib/fallback-food-image";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { toPersianDigits } from "@/lib/design/numbers";
import type { HomePortalItem } from "@/lib/homepage-portal";
import type { PublicAdBanner } from "@/lib/repositories/ads";
import { DEFAULT_SITE_CONFIG, type SiteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import type { RecipeCardSummary, Vertical } from "@/data/types";

export type ExploreGroup = {
  vertical: Vertical;
  recipes: RecipeCardSummary[];
  totalCount?: number;
};

const FEATURED_TOOL_SLUGS = [
  "pizza-dough",
  "bread-scaler",
  "coffee-ratio",
  "coffee-brew-timer",
  "ingredients-per-serving",
  "ingredient-unit-converter",
  "nutrition-from-ingredients",
] as const;

const HOME_OCCASIONS = [
  {
    slug: "breakfast",
    fa: "صبحانه",
    en: "Breakfast",
    subFa: "شروع پرانرژی روز",
    subEn: "Bright morning plates",
    image: OCCASION_FALLBACK_IMAGES.breakfast,
    color: "mustard",
  },
  {
    slug: "weeknight",
    fa: "شام سریع",
    en: "Weeknight Dinner",
    subFa: "کم‌زمان و خوش‌طعم",
    subEn: "Fast everyday dinners",
    image: OCCASION_FALLBACK_IMAGES.weeknight,
    color: "cooking",
  },
  {
    slug: "banquet",
    fa: "مهمانی و دورهمی",
    en: "Hosting & Banquet",
    subFa: "سفره‌های مجلسی",
    subEn: "Crowd-pleasing spreads",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "brand",
  },
  {
    slug: "picnic",
    fa: "پیک‌نیک و بیرون‌بر",
    en: "Picnic & On-the-Go",
    subFa: "خوراکی‌های خوش‌سفر",
    subEn: "Portable bites",
    image: OCCASION_FALLBACK_IMAGES.picnic,
    color: "crust",
  },
  {
    slug: "snack",
    fa: "میان‌وعده و عصرانه",
    en: "Snacks & Treats",
    subFa: "لقمه و شیرینی سبک",
    subEn: "Light afternoon bites",
    image: OCCASION_FALLBACK_IMAGES.snack,
    color: "olive",
  },
  {
    slug: "post-workout",
    fa: "پس از تمرین",
    en: "Post-Workout",
    subFa: "پرپروتئین و مقوی",
    subEn: "High-protein recovery",
    image: OCCASION_FALLBACK_IMAGES["post-workout"],
    color: "health",
  },
] as const;

type FeedEntry = {
  kind: "recipe" | "article" | "video";
  slug: string;
  href: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  image: string;
  verticalId: string;
  tags: string[];
  metaFa: string;
  metaEn: string;
};

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="mb-5 flex items-center gap-2.5 sm:mb-6">
      <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
      <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
    </div>
  );
}

export function HomeDynamicSections({
  recentRecipes,
  exploreVerticals,
  editorPicks = [],
  railTopAd = null,
  railStickyAd = null,
  infeedAd = null,
  siteConfig = DEFAULT_SITE_CONFIG,
}: {
  recentRecipes: RecipeCardSummary[];
  exploreVerticals: ExploreGroup[];
  editorPicks?: HomePortalItem[];
  railTopAd?: PublicAdBanner | null;
  railStickyAd?: PublicAdBanner | null;
  infeedAd?: PublicAdBanner | null;
  siteConfig?: SiteConfig;
}) {
  const { t, isFa } = useLanguage();
  const content = useContent();
  const { getLatestArticles, getProducts, getVertical } = content;
  const ui = UI.home as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const toolsUi = UI.tools as Record<string, string>;
  const aboutUi = UI.about as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const [feedFilter, setFeedFilter] = useState<"all" | "recipe" | "article" | "video">("all");
  const latestArticles = getLatestArticles(12);
  const allPublishedArticles = typeof content.getArticles === "function" ? content.getArticles() : [];
  const sourceArticles = allPublishedArticles.length > 0 ? allPublishedArticles : latestArticles;
  const featuredProducts = getProducts().slice(0, 8);
  const calculatorBySlug = new Map(CALCULATORS.map((calculator) => [calculator.slug, calculator]));
  const featuredTools = FEATURED_TOOL_SLUGS.map((slug) => calculatorBySlug.get(slug)).filter(
    (tool): tool is NonNullable<typeof tool> => Boolean(tool && tool.status === "live"),
  );

  const feedItems = useMemo<FeedEntry[]>(() => {
    const recipeEntries: FeedEntry[] = recentRecipes.map((recipe) => {
      const mins = (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0);
      return {
        kind: "recipe",
        slug: recipe.slug,
        href: `/recipes/${recipe.slug}`,
        titleFa: recipe.title_fa ?? recipe.slug,
        titleEn: recipe.title_en ?? recipe.slug,
        excerptFa: recipe.description_fa ?? "",
        excerptEn: recipe.description_en ?? "",
        image: recipe.image ?? "",
        verticalId: recipe.vertical ?? "cooking",
        tags: recipe.tags ?? [],
        metaFa: mins > 0 ? formatRecipeDuration(mins, true) : "دستور پخت",
        metaEn: mins > 0 ? formatRecipeDuration(mins, false) : "Recipe",
      };
    });
    const mapArticleEntry = (article: (typeof sourceArticles)[number], kind: "article" | "video"): FeedEntry => {
      const minFa = article.reading_minutes_fa ?? 4;
      const minEn = article.reading_minutes_en ?? 4;
      return {
        kind,
        slug: article.slug,
        href: `/log/${article.slug}`,
        titleFa: article.title_fa ?? article.slug,
        titleEn: article.title_en ?? article.slug,
        excerptFa: article.excerpt_fa ?? "",
        excerptEn: article.excerpt_en ?? "",
        image: article.cover ?? "",
        verticalId: article.vertical ?? "cooking",
        tags: article.tags ?? [],
        metaFa: kind === "video" ? "ویدیوی بایت" : `${toPersianDigits(minFa)} دقیقه مطالعه`,
        metaEn: kind === "video" ? "Video" : `${minEn} min read`,
      };
    };
    const sortedArticles = [...sourceArticles].sort(
      (a, b) => new Date(b.publish_date ?? 0).getTime() - new Date(a.publish_date ?? 0).getTime(),
    );
    const videoEntries = sortedArticles
      .filter((article) => (article.tags ?? []).includes("video"))
      .map((article) => mapArticleEntry(article, "video"));
    const articleEntries = sortedArticles
      .filter((article) => !(article.tags ?? []).includes("video"))
      .map((article) => mapArticleEntry(article, "article"));

    if (feedFilter === "recipe") return recipeEntries.slice(0, 6);
    if (feedFilter === "video") return videoEntries.slice(0, 6);
    if (feedFilter === "article") return articleEntries.slice(0, 6);

    const mixed: FeedEntry[] = [];
    const maxLen = Math.max(
      recipeEntries.length,
      videoEntries.length,
      articleEntries.length,
    );
    for (let i = 0; i < maxLen && mixed.length < 6; i += 1) {
      if (recipeEntries[i]) mixed.push(recipeEntries[i]);
      if (mixed.length >= 6) break;
      if (videoEntries[i]) mixed.push(videoEntries[i]);
      if (mixed.length >= 6) break;
      if (articleEntries[i]) mixed.push(articleEntries[i]);
    }
    return mixed;
  }, [feedFilter, recentRecipes, sourceArticles]);

  const resolvedEditorPicks: HomePortalItem[] = useMemo(() => {
    if (editorPicks.length > 0) return editorPicks.slice(0, 5);
    return recentRecipes.slice(0, 5).map((recipe) => {
      const mins = (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0);
      return {
        kind: "recipe",
        slug: recipe.slug,
        href: `/recipes/${recipe.slug}`,
        titleFa: recipe.title_fa ?? recipe.slug,
        titleEn: recipe.title_en ?? recipe.slug,
        image: recipe.image ?? "",
        verticalId: recipe.vertical ?? "cooking",
        tags: recipe.tags ?? [],
        metaFa: mins > 0 ? formatRecipeDuration(mins, true) : "دستور پخت",
        metaEn: mins > 0 ? formatRecipeDuration(mins, false) : "Recipe",
      };
    });
  }, [editorPicks, recentRecipes]);

  const quickTools = featuredTools.slice(0, 5);
  const occasionsTitle = ui.occasions_title_fa
    ? isFa
      ? ui.occasions_title_fa
      : (ui.occasions_title_en ?? "Occasions & Meals")
    : isFa
      ? "مناسبت‌ها و وعده‌ها"
      : "Occasions & Meals";
  const occasionsSub = ui.occasions_sub_fa
    ? isFa
      ? ui.occasions_sub_fa
      : (ui.occasions_sub_en ?? "Find the right dish for every hour of the day and every table.")
    : isFa
      ? "برای هر ساعت روز و هر جمعی، دستور مناسب همان لحظه را پیدا کن."
      : "Find the right dish for every hour of the day and every table.";
  const occasionsAll = ui.occasions_all_fa
    ? isFa
      ? ui.occasions_all_fa
      : (ui.occasions_all_en ?? "All occasions")
    : isFa
      ? "همهٔ مناسبت‌ها"
      : "All occasions";

  return (
    <>
      {/* ---------------- photo-forward occasions & meal times ---------------- */}
      <section data-reveal aria-label={occasionsTitle} className="bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
            <div>
              <SectionHeading title={occasionsTitle} />
              <p className="-mt-3 max-w-[60ch] text-sm leading-6 text-ink-soft">{occasionsSub}</p>
            </div>
            <Link
              href="/tags"
              className={cn(
                "inline-flex min-h-10 shrink-0 items-center gap-1.5 text-brand-deep hover:underline",
                isFa ? "font-body text-xs font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
              )}
            >
              <span>{occasionsAll}</span>
              <Arrow className="size-3.5" aria-hidden />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5">
            {HOME_OCCASIONS.map((occasion) => {
              const vc = getVerticalColor(occasion.color);
              const label = isFa ? occasion.fa : occasion.en;
              const sub = isFa ? occasion.subFa : occasion.subEn;
              return (
                <Link
                  key={occasion.slug}
                  href={`/tags/${occasion.slug}`}
                  {...vc.data}
                  className="group/occ relative aspect-[4/3] overflow-hidden surface-raised bg-ink text-cream hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Image
                    src={occasion.image}
                    alt={label}
                    width={800}
                    height={600}
                    sizes="(max-width: 640px) 50vw, 33vw"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover/occ:scale-[1.05] motion-reduce:transform-none"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/35 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 z-10 p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold leading-snug text-cream transition-colors group-hover/occ:text-mustard sm:text-lg">
                        {label}
                      </h3>
                      <Arrow
                        className="size-4 shrink-0 text-mustard transition-transform duration-200 group-hover/occ:translate-x-1 rtl:group-hover/occ:-translate-x-1"
                        aria-hidden
                      />
                    </div>
                    <p className="mt-0.5 line-clamp-1 font-body text-[11px] font-medium text-cream/85 sm:text-xs">
                      {sub}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- Zoomg-style 2-column portal feed + sticky sidebar ---------------- */}
      {siteConfig.sections.showPortalFeed && (recentRecipes.length > 0 || latestArticles.length > 0) && (
        <section
          data-reveal
          aria-label={isFa ? "تازه‌ترین‌های بایت" : "Latest from BYTE"}
          className="bg-cream"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
              {/* Main stream column */}
              <div className="min-w-0 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
                  <h2 className="flex items-center gap-2.5 font-display text-2xl font-bold sm:text-3xl">
                    <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
                    {isFa ? "تازه‌ترین‌های بایت" : "Latest from BYTE"}
                  </h2>
                  <div
                    role="group"
                    aria-label={isFa ? "فیلتر فید صفحه اصلی" : "Filter homepage feed"}
                    className="flex flex-wrap gap-1.5"
                  >
                    {(
                      [
                        { id: "all", fa: "همه", en: "All" },
                        { id: "recipe", fa: "دستورها", en: "Recipes" },
                        { id: "video", fa: "ویدیوها", en: "Videos" },
                        { id: "article", fa: "مقالات", en: "Log" },
                      ] as const
                    ).map((tab) => {
                      const active = feedFilter === tab.id;
                      return (
                        <Button
                          key={tab.id}
                          type="button"
                          size="xs"
                          variant={active ? "ink" : "outline"}
                          aria-pressed={active}
                          onClick={() => setFeedFilter(tab.id)}
                          className="font-body text-xs font-bold"
                        >
                          {isFa ? tab.fa : tab.en}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {feedItems.length > 0 ? (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    {feedItems.map((item, idx) => {
                      const vertical = getVertical(item.verticalId);
                      const title = isFa ? item.titleFa : item.titleEn;
                      const excerpt = isFa ? item.excerptFa : item.excerptEn;
                      const meta = isFa ? item.metaFa : item.metaEn;
                      const verticalName = vertical
                        ? isFa
                          ? vertical.name_fa
                          : vertical.name_en
                        : item.verticalId;
                      const articleType =
                        item.kind !== "recipe" ? resolvePrimaryArticleType(item.tags) : undefined;
                      const KindIcon =
                        item.kind === "recipe"
                          ? ChefHat
                          : item.kind === "video"
                            ? Play
                            : BookOpenText;
                      const coverSrc = resolveFoodImage(item.image, {
                        verticalId: item.verticalId,
                        kind: item.kind === "video" ? "article" : item.kind,
                        slug: item.slug,
                      });

                      return (
                        <Fragment key={`${item.kind}:${item.slug}`}>
                          <ByteCard
                            className="feed-card"
                            href={item.href}
                            ariaLabel={title}
                            verticalColor={vertical?.color ?? "mustard"}
                            isFa={isFa}
                            photoSrc={coverSrc}
                            photoAlt={title}
                            topStartBadges={
                              <>
                                <Badge variant="vertical" className="px-2 py-0.5 text-[10px] font-bold shadow-hard-xs">
                                  {verticalName}
                                </Badge>
                                {articleType ? (
                                  <ArticleTypeBadge meta={articleType} isFa={isFa} className="shadow-hard-xs" />
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-base border border-border bg-surface/95 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink shadow-hard-xs">
                                    <KindIcon className="size-3 text-brand-deep" aria-hidden />
                                    {item.kind === "recipe"
                                      ? isFa
                                        ? "دستور"
                                        : "Recipe"
                                      : isFa
                                        ? "مقاله"
                                        : "Article"}
                                  </span>
                                )}
                              </>
                            }
                            bottomStartPill={
                              <ByteCardPhotoPill>
                                <Clock3 className="size-3 text-mustard" aria-hidden />
                                <span>{meta}</span>
                              </ByteCardPhotoPill>
                            }
                            title={title}
                            titleDir="auto"
                            description={excerpt || undefined}
                            footerCta={isFa ? "مشاهده" : "Read"}
                            afterBody={
                              item.tags.length > 0 ? (
                                <div dir={isFa ? "rtl" : "ltr"} className="mt-3 flex flex-wrap justify-start gap-1.5">
                                  {item.tags.slice(0, 3).map((tag) => (
                                    <TagChip key={tag} slug={tag} />
                                  ))}
                                </div>
                              ) : undefined
                            }
                          />

                          {idx === 1 && infeedAd && (
                            <div className="sm:col-span-2">
                              <AdSlot slot="home_infeed" ad={infeedAd} />
                            </div>
                          )}
                        </Fragment>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-base border-2 border-line bg-surface px-4 py-6 text-sm text-ink-soft">
                    {isFa ? "هنوز موردی در این فیلتر ثبت نشده است." : "No items match this filter yet."}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href="/recipes" className="gap-1.5 font-body text-xs font-bold">
                      {isFa ? "آرشیو همه دستورها" : "All recipes"}
                      <Arrow className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/log" className="gap-1.5 font-body text-xs font-bold">
                      {isFa ? "همه مقالات لاگ" : "All log articles"}
                      <Arrow className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/videos" className="gap-1.5 font-body text-xs font-bold">
                      {isFa ? "همهٔ ویدیوها" : "All videos"}
                      <Arrow className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Sticky sidebar rail */}
              <aside
                aria-label={isFa ? "ستون کناری صفحه اصلی" : "Homepage sidebar"}
                className="space-y-4 lg:sticky lg:top-[calc(var(--site-header-h)+1rem)] lg:max-h-[calc(100dvh-var(--site-header-h)-2rem)] lg:self-start lg:overflow-y-auto lg:pe-1 lg:pb-1"
              >
                {railTopAd && <AdSlot slot="home_rail_top" ad={railTopAd} />}

                {quickTools.length > 0 && (
                  <section className="overflow-hidden rounded-base border-2 border-border bg-surface shadow-hard-sm">
                    <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-2.5">
                      <h3 className="font-display text-base font-bold">
                        {isFa ? "ابزارهای سریع" : "Quick Tools"}
                      </h3>
                      <Link
                        href="/tools"
                        className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep hover:underline"
                      >
                        {isFa ? "همه" : "All"}
                      </Link>
                    </div>
                    <ul className="divide-y divide-line">
                      {quickTools.map((tool) => {
                        const Icon = CALCULATOR_ICONS[tool.icon];
                        return (
                          <li key={tool.id}>
                            <Link
                              href={`/tools/${tool.slug}`}
                              className="flex items-center gap-3 px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-dim hover:text-brand-deep"
                            >
                              <Icon className="size-4 shrink-0 text-brand-deep" aria-hidden />
                              <span className="truncate font-body">
                                {isFa ? tool.nameFa : tool.nameEn}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                {resolvedEditorPicks.length > 0 && (
                  <section className="overflow-hidden rounded-base border-2 border-border bg-surface shadow-hard-sm">
                    <div className="border-b-2 border-border bg-ink px-4 py-2.5 text-cream">
                      <p className="font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-mustard">
                        BYTE · CURATED
                      </p>
                      <h3 className="mt-0.5 font-display text-base font-bold">
                        {isFa ? "پیشنهاد سردبیر" : "Editor's Picks"}
                      </h3>
                    </div>
                    <ol className="divide-y divide-line">
                      {resolvedEditorPicks.map((pick, index) => (
                        <li key={`${pick.kind}:${pick.slug}`}>
                          <Link
                            href={pick.href}
                            className="group flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-surface-dim"
                          >
                            <span
                              dir="ltr"
                              className="inline-flex size-6 shrink-0 items-center justify-center rounded-base border border-border bg-mustard font-mono text-[10px] font-bold text-ink-on-accent"
                            >
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                dir="auto"
                                className="line-clamp-2 font-display text-sm font-bold leading-snug text-ink group-hover:text-brand-deep"
                              >
                                {isFa ? pick.titleFa : pick.titleEn}
                              </p>
                              <p className="mt-1 font-body text-[11px] text-ink-soft">
                                {isFa ? pick.metaFa : pick.metaEn}
                              </p>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {railStickyAd && <AdSlot slot="home_rail_sticky" ad={railStickyAd} />}
              </aside>
            </div>
          </div>
        </section>
      )}

      {/* ---------------- explore categories ---------------- */}
      {exploreVerticals.length > 0 && (
        <section data-reveal aria-label={isFa ? "کاوش دسته‌ها" : "Explore Categories"} className="cv-auto bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
            <SectionHeading title={isFa ? "کاوش دسته‌ها" : "Explore Categories"} />
            <Tabs dir={isFa ? "rtl" : "ltr"} defaultValue={exploreVerticals[0].vertical.id}>
              <TabsList
                aria-label={isFa ? "انتخاب ورتیکال برای کاوش دستورها" : "Choose a vertical to explore recipes"}
                className="h-auto w-full max-w-full flex-wrap justify-start gap-2 border-0 border-b border-line/70 bg-transparent p-0 pb-2 shadow-none"
              >
                {exploreVerticals.map(({ vertical, recipes, totalCount }) => {
                  const color = getVerticalColor(vertical.color);
                  const badgeCount = totalCount ?? recipes.length;
                  return (
                    <TabsTrigger
                      key={vertical.id}
                      value={vertical.id}
                      {...color.data}
                      className="min-h-11 min-w-24 flex-none justify-center gap-2 rounded-base border-2 border-border bg-secondary-background px-3 py-2 font-body text-sm font-bold text-foreground shadow-hard-xs transition-colors data-[state=active]:border-border data-[state=active]:bg-[var(--vertical-primary)] data-[state=active]:text-[var(--vertical-text)] data-[state=active]:shadow-hard-sm"
                    >
                      <span>{isFa ? vertical.name_fa : vertical.name_en}</span>
                      {badgeCount > 0 && (
                        <span dir="ltr" className="font-mono text-[10px] opacity-75">
                          {isFa
                            ? toPersianDigits(badgeCount.toLocaleString("en-US"))
                            : badgeCount.toLocaleString("en-US")}
                        </span>
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>

              {exploreVerticals.map(({ vertical, recipes }) => {
                const color = getVerticalColor(vertical.color);
                return (
                  <TabsContent key={vertical.id} value={vertical.id} className="mt-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span aria-hidden {...color.data} className={`inline-block size-3 shrink-0 rounded-[2px] border-2 border-border ${color.bg}`} />
                        <div className="min-w-0">
                          <h3 className="font-display text-xl font-bold uppercase">
                            {isFa ? vertical.name_fa : vertical.name_en}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-ink-soft">
                            {isFa ? vertical.tagline_fa : vertical.tagline_en}
                          </p>
                        </div>
                      </div>
                      <Link
                        href={verticalPageHref(vertical.id)}
                        className={cn(
                          "inline-flex min-h-10 shrink-0 items-center gap-1.5 text-brand-deep",
                          isFa ? "font-body text-xs font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
                        )}
                      >
                        {t(ui, "explore_vertical")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                    {recipes.length > 0 ? (
                      <HomeCardRail
                        label={isFa ? `دستورهای ${vertical.name_fa}` : `${vertical.name_en} recipes`}
                        isFa={isFa}
                        allHref={verticalPageHref(vertical.id)}
                        allLabel={isFa ? `همهٔ دستورهای ${vertical.name_fa}` : `ALL ${vertical.name_en} RECIPES`}
                      >
                        {recipes.slice(0, 6).map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
                      </HomeCardRail>
                    ) : (
                      <p className="rounded-base border-2 border-line bg-surface-dim px-4 py-6 text-sm text-ink-soft">
                        {isFa ? "فعلاً دستوری برای نمایش در این بخش نداریم." : "No recipes to show in this section yet."}
                      </p>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>
          </div>
        </section>
      )}

      {/* ---------------- products ---------------- */}
      {siteConfig.sections.showShop && (
        <section data-reveal aria-label={t(shopUi, "title")} className="cv-auto bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
            <div className="mb-5">
              <SectionHeading title={t(shopUi, "title")} />
              <p className="-mt-3 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(shopUi, "sub")}</p>
            </div>
            {featuredProducts.length > 0 ? (
              <HomeCardRail
                label={isFa ? "محصولات بایت" : "BYTE products"}
                isFa={isFa}
                allHref="/shop"
                allLabel={isFa ? "همهٔ محصولات" : "ALL PRODUCTS"}
              >
                {featuredProducts.slice(0, 6).map((product) => <ProductCard key={product.slug} product={product} />)}
              </HomeCardRail>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-base border-2 border-line bg-surface px-5 py-6">
                <p className="text-sm leading-6 text-ink-soft">{t(shopUi, "empty")}</p>
                <Link href="/shop" className="font-body text-xs font-bold text-brand-deep">
                  {isFa ? "مشاهدهٔ قفسه" : "OPEN THE PANTRY"}
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ---------------- tools (curated highlights) ---------------- */}
      {siteConfig.sections.showTools && (
        <section data-reveal aria-label={t(toolsUi, "title")} className="cv-auto bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="mb-5">
            <SectionHeading title={t(toolsUi, "title")} />
            <p className="-mt-3 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(toolsUi, "sub")}</p>
          </div>
          <HomeCardRail
            label={isFa ? "ابزارهای فعال بایت" : "Active BYTE tools"}
            isFa={isFa}
            allHref="/tools"
            allLabel={isFa ? "همهٔ ابزارها" : "ALL TOOLS"}
          >
            {featuredTools.map((tool) => {
              const vertical = exploreVerticals.find((item) => item.vertical.id === tool.vertical)?.vertical;
              const Icon = CALCULATOR_ICONS[tool.icon];
              return (
                <ToolCard
                  key={tool.id}
                  href={`/tools/${tool.slug}`}
                  icon={<Icon className="size-5" aria-hidden />}
                  name={isFa ? tool.nameFa : tool.nameEn}
                  description={isFa ? tool.descFa : tool.descEn}
                  verticalColor={vertical?.color ?? "mustard"}
                  verticalLabel={vertical ? (isFa ? vertical.name_fa : vertical.name_en) : undefined}
                  ctaLabel={isFa ? "باز کردن ابزار" : "OPEN TOOL"}
                  isFa={isFa}
                />
              );
            })}
          </HomeCardRail>
        </div>
      </section>
      )}

      {/* ---------------- about BYTE ---------------- */}
      <section data-reveal aria-label={t(aboutUi, "title")} className="bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
          <Card className="relative gap-0 overflow-hidden border-s-4 border-s-brand-deep bg-surface p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div className="flex items-start gap-4">
                <span aria-hidden className="hidden size-14 shrink-0 items-center justify-center rounded-base border-2 border-border bg-ink sm:inline-flex">
                  <PixelCrumb size={42} className="home-about-crumb-mascot" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold sm:text-2xl">{t(aboutUi, "title")}</h2>
                  <p className="body-fa mt-2 max-w-[62ch] text-sm leading-7 text-ink-soft">
                    {t(aboutUi, "lede")}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <Button asChild>
                  <Link href="/about" className="font-body text-sm font-bold">{isFa ? "بیشتر دربارهٔ بایت" : "MORE ABOUT BYTE"}</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/contact" className="font-body text-sm font-semibold">{isFa ? "تماس با ما" : "CONTACT US"}</Link>
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </section>
    </>
  );
}
