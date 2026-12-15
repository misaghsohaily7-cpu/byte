"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, Hash, Play, Search, Video, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { normalizeFa, UI, useContent } from "@/data/client";
import type { Article, RecipeFamily } from "@/data/types";
import { getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals } from "@/lib/vertical-routes";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { suggestRecipesForArticle, suggestRecipesForRecipe } from "@/lib/content-graph";
import {
  parseVideoEmbed,
  VIDEO_PLATFORM_LABELS,
  type VideoPlatform,
} from "@/lib/video-embeds";
import { toPersianDigits } from "@/lib/design/numbers";
import { PageHero } from "@/components/layout/page-hero";
import {
  CatalogSidebarLayout,
  FilterSidebarGroup,
  FilterSidebarOption,
} from "@/components/layout/catalog-sidebar-layout";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { SectionActionLink } from "@/components/retro/action-link";
import { ClearFiltersButton } from "@/components/retro/catalog-filter-controls";
import { ByteCard, ByteCardPhotoPill } from "@/components/retro/byte-card";
import { VideoEmbedPlayer } from "@/components/retro/video-embed-player";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ArticleCard } from "@/components/retro/article-card";
import { TagChip } from "@/components/retro/tag-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

type VideoEntry = {
  id: string;
  kind: "article" | "recipe";
  slug: string;
  href: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  cover: string;
  vertical: string;
  tags: string[];
  publishDate: string;
  videoUrl: string | null;
  platform: VideoPlatform | null;
  sourceArticle?: Article;
  sourceRecipe?: RecipeFamily;
};

const PLATFORMS: readonly VideoPlatform[] = ["youtube", "instagram", "aparat", "direct"];

/** Public Video Hub (`/videos`), unifying standalone Video posts + Recipes with video links. */
export function VideosScreen({
  videoUrlByArticleSlug = {},
  videoUrlByRecipeSlug = {},
}: {
  videoUrlByArticleSlug?: Record<string, string>;
  videoUrlByRecipeSlug?: Record<string, string>;
}) {
  const content = useContent();
  const { getArticles, getVerticals, getVertical, getVerticalDisplayName, getTagBySlug } = content;
  const { t, lang, isFa } = useLanguage();
  const ui = (UI.videos ?? {}) as Record<string, string>;
  const navUi = (UI.header ?? {}) as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();

  const activePlatform = (searchParams.get("platform") ?? "") as VideoPlatform | "";
  const activeVertical = searchParams.get("vertical") ?? "";
  const activeTag = searchParams.get("tag")?.trim() ?? "";
  const [query, setQuery] = useState("");

  const allVideos = useMemo<VideoEntry[]>(() => {
    const articles = getArticles();
    const recipes = typeof content.getRecipes === "function" ? content.getRecipes() : [];

    const articleEntries: VideoEntry[] = articles
      .filter((article) => article.tags.includes("video"))
      .map((article) => {
        const videoUrl = videoUrlByArticleSlug[article.slug] ?? null;
        const parsed = parseVideoEmbed(videoUrl);
        return {
          id: `article:${article.slug}`,
          kind: "article",
          slug: article.slug,
          href: `/log/${article.slug}`,
          titleFa: article.title_fa,
          titleEn: article.title_en,
          excerptFa: article.excerpt_fa,
          excerptEn: article.excerpt_en,
          cover: article.cover || parsed?.thumbnailUrl || "",
          vertical: article.vertical,
          tags: article.tags,
          publishDate: article.publish_date,
          videoUrl,
          platform: parsed?.platform ?? null,
          sourceArticle: article,
        };
      });

    const recipeEntries: VideoEntry[] = recipes
      .filter((recipe) => Boolean(videoUrlByRecipeSlug[recipe.slug] || recipe.video_url))
      .map((recipe) => {
        const videoUrl = videoUrlByRecipeSlug[recipe.slug] ?? recipe.video_url ?? null;
        const parsed = parseVideoEmbed(videoUrl);
        return {
          id: `recipe:${recipe.slug}`,
          kind: "recipe",
          slug: recipe.slug,
          href: `/recipes/${recipe.slug}`,
          titleFa: recipe.title_fa,
          titleEn: recipe.title_en,
          excerptFa: recipe.description_fa,
          excerptEn: recipe.description_en,
          cover: recipe.image || parsed?.thumbnailUrl || "",
          vertical: recipe.vertical,
          tags: recipe.tags,
          publishDate: recipe.updated_at ?? "2026-01-01",
          videoUrl,
          platform: parsed?.platform ?? null,
          sourceRecipe: recipe,
        };
      });

    return [...articleEntries, ...recipeEntries].sort((a, b) =>
      b.publishDate.localeCompare(a.publishDate),
    );
  }, [getArticles, content, videoUrlByArticleSlug, videoUrlByRecipeSlug]);

  const verticals = useMemo(() => orderVerticals(getVerticals()), [getVerticals]);

  const videoTagPills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allVideos) {
      for (const slug of new Set(item.tags)) {
        if (!slug || slug === "video") continue;
        counts.set(slug, (counts.get(slug) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 14)
      .map(([slug, count]) => ({ slug, count, tag: getTagBySlug(slug) }));
  }, [allVideos, getTagBySlug]);

  const filtered = useMemo(() => {
    const q = normalizeFa(query.trim());
    return allVideos.filter((item) => {
      if (activePlatform && item.platform !== activePlatform) return false;
      if (activeVertical && item.vertical !== activeVertical) return false;
      if (activeTag && !item.tags.includes(activeTag)) return false;
      if (!q) return true;
      const hay = normalizeFa(
        `${item.titleFa} ${item.titleEn} ${item.excerptFa} ${item.excerptEn} ${item.tags.join(" ")}`,
      );
      return hay.includes(q);
    });
  }, [allVideos, activePlatform, activeVertical, activeTag, query]);

  const leadVideo: VideoEntry | undefined = filtered[0];
  const restVideos = leadVideo ? filtered.slice(1) : [];
  const pagination = useCatalogPagination(restVideos);

  const connectedRecipes = useMemo(() => {
    const allRecipes = typeof content.getRecipes === "function" ? content.getRecipes() : [];
    if (allRecipes.length === 0) return [];
    const seen = new Set<string>(
      filtered.filter((v) => v.kind === "recipe").map((v) => v.slug),
    );
    const picked: RecipeFamily[] = [];
    for (const v of filtered.slice(0, 4)) {
      const suggestions = v.sourceArticle
        ? suggestRecipesForArticle({ article: v.sourceArticle, allRecipes, max: 2 })
        : v.sourceRecipe
          ? suggestRecipesForRecipe({ recipe: v.sourceRecipe, allRecipes, max: 2 })
          : [];
      for (const rec of suggestions) {
        if (!seen.has(rec.slug)) {
          seen.add(rec.slug);
          picked.push(rec);
          if (picked.length >= 3) return picked;
        }
      }
    }
    return allRecipes.filter((r) => !seen.has(r.slug)).slice(0, 3);
  }, [content, filtered]);

  const connectedArticles = useMemo(() => {
    const pool = getArticles().filter((a) => !a.tags.includes("video"));
    const tagSet = new Set(
      filtered.flatMap((v) => v.tags.filter((slug) => slug !== "video")),
    );
    return pool
      .map((article) => {
        let overlap = 0;
        for (const slug of article.tags) if (tagSet.has(slug)) overlap += 1;
        if (activeVertical && article.vertical === activeVertical) overlap += 1;
        return { article, overlap };
      })
      .sort(
        (a, b) =>
          b.overlap - a.overlap ||
          b.article.publish_date.localeCompare(a.article.publish_date),
      )
      .slice(0, 3)
      .map((entry) => entry.article);
  }, [getArticles, filtered, activeVertical]);

  function updateParam(key: "platform" | "vertical" | "tag", value: string) {
    const next = new URLSearchParams(searchParamsKey);
    const current = next.get(key) ?? "";
    if (value && value !== current) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function resetFilters() {
    setQuery("");
    router.replace(pathname, { scroll: false });
  }

  const fmt = (n: number) =>
    isFa ? toPersianDigits(String(n)) : n.toLocaleString("en-US");

  const activeFilterCount =
    Number(Boolean(query.trim())) +
    Number(Boolean(activePlatform)) +
    Number(Boolean(activeVertical)) +
    Number(Boolean(activeTag));

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: t(navUi, "videos") !== "videos" ? t(navUi, "videos") : isFa ? "ویدیوها" : "Videos" }]}
        kicker={t(ui, "kicker")}
        title={t(ui, "title")}
        description={t(ui, "sub")}
        className="[&>div]:2xl:max-w-[1280px]"
      >
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Badge variant="mustard" className="font-body text-xs font-bold">
            {isFa ? `${fmt(allVideos.length)} ویدیو` : `${fmt(allVideos.length)} videos`}
          </Badge>
          {PLATFORMS.map((plat) => {
            const count = allVideos.filter((v) => v.platform === plat).length;
            if (count === 0) return null;
            return (
              <Badge key={plat} variant="outline" className="font-body text-xs font-bold">
                {isFa ? VIDEO_PLATFORM_LABELS[plat].fa : VIDEO_PLATFORM_LABELS[plat].en}: {fmt(count)}
              </Badge>
            );
          })}
        </div>
      </PageHero>

      <section className="mx-auto w-full max-w-6xl space-y-8 px-4 py-5 sm:px-6 sm:py-8 2xl:max-w-[1280px]">
        <CatalogSidebarLayout
          sidebarTitle={isFa ? "فیلتر ویدیوها" : "Filter videos"}
          sidebarLabel={isFa ? "فیلترهای ویدیو" : "Video filters"}
          activeFilterCount={activeFilterCount}
          onClearAll={resetFilters}
          clearLabel={isFa ? "پاک‌کردن" : "Reset"}
          isFa={isFa}
          resultsSummary={
            <p className="font-body text-xs font-bold text-ink-soft">
              <span dir="ltr" className="text-brand-deep">{fmt(filtered.length)}</span>{" "}
              {isFa ? "ویدیو" : "videos"}
            </p>
          }
          sidebar={
            <>
              <FilterSidebarGroup title={isFa ? "جست‌وجو" : "Search"}>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
                    aria-hidden
                  />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t(ui, "search_ph")}
                    aria-label={t(ui, "search_ph")}
                    className="h-10 bg-cream ps-9 pe-3 font-body text-xs"
                  />
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "پلتفرم ویدیو" : "Platform"}>
                <div role="group" aria-label={isFa ? "فیلتر پلتفرم ویدیو" : "Filter by platform"} className="space-y-1.5">
                  <FilterSidebarOption
                    active={activePlatform === ""}
                    ariaPressed={activePlatform === ""}
                    onClick={() => updateParam("platform", "")}
                    label={t(ui, "all_platforms")}
                    count={fmt(allVideos.length)}
                  />
                  {PLATFORMS.map((plat) => {
                    const count = allVideos.filter((v) => v.platform === plat).length;
                    const active = activePlatform === plat;
                    const label = isFa ? VIDEO_PLATFORM_LABELS[plat].fa : VIDEO_PLATFORM_LABELS[plat].en;
                    return (
                      <FilterSidebarOption
                        key={plat}
                        active={active}
                        ariaPressed={active}
                        onClick={() => updateParam("platform", plat)}
                        label={label}
                        count={fmt(count)}
                      />
                    );
                  })}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "بخش‌های بایت" : "Worlds"}>
                <div role="group" aria-label={isFa ? "فیلتر بر اساس بخش" : "Filter by section"} className="space-y-1.5">
                  <FilterSidebarOption
                    active={activeVertical === ""}
                    ariaPressed={activeVertical === ""}
                    onClick={() => updateParam("vertical", "")}
                    label={t(ui, "all_worlds")}
                  />
                  {verticals.map((v) => {
                    const active = activeVertical === v.id;
                    const vc = getVerticalColor(v.color);
                    const count = allVideos.filter((item) => item.vertical === v.id).length;
                    if (count === 0 && !active) return null;
                    return (
                      <FilterSidebarOption
                        key={v.id}
                        active={active}
                        ariaPressed={active}
                        dataAttrs={vc.data}
                        onClick={() => updateParam("vertical", v.id)}
                        activeClassName="border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]"
                        leading={
                          <span
                            aria-hidden
                            className={cn(
                              "size-2.5 shrink-0 rounded-full border border-border",
                              active ? "bg-surface" : "bg-[var(--vertical-primary)]",
                            )}
                          />
                        }
                        label={isFa ? v.name_fa : v.name_en}
                        count={fmt(count)}
                      />
                    );
                  })}
                </div>
              </FilterSidebarGroup>

              {(videoTagPills.length > 0 || activeTag) && (
                <FilterSidebarGroup
                  title={isFa ? "برچسب‌ها" : "Tags"}
                  icon={<Hash className="size-3.5 text-brand-deep" aria-hidden />}
                >
                  <div
                    role="group"
                    aria-label={isFa ? "فیلتر ویدیوها بر اساس برچسب" : "Filter videos by tag"}
                    className="flex flex-wrap gap-1.5"
                  >
                    <Button
                      type="button"
                      size="xs"
                      variant={!activeTag ? "mustard" : "neutral"}
                      aria-pressed={!activeTag}
                      onClick={() => updateParam("tag", "")}
                      className="font-body text-[11px] font-bold normal-case tracking-normal"
                    >
                      {t(ui, "all_tags")}
                    </Button>
                    {activeTag && !videoTagPills.some((p) => p.slug === activeTag) && (
                      <Button
                        type="button"
                        size="xs"
                        variant="mustard"
                        aria-pressed
                        onClick={() => updateParam("tag", "")}
                        className="gap-1 font-body text-[11px] font-bold normal-case tracking-normal"
                      >
                        #{getTagBySlug(activeTag)?.[isFa ? "name_fa" : "name_en"] ?? activeTag}
                        <X className="size-3" aria-hidden />
                      </Button>
                    )}
                    {videoTagPills.map(({ slug, tag }) => {
                      const active = activeTag === slug;
                      const label = tag ? (isFa ? tag.name_fa : tag.name_en) : slug;
                      return (
                        <Button
                          key={slug}
                          type="button"
                          size="xs"
                          variant={active ? "mustard" : "neutral"}
                          aria-pressed={active}
                          onClick={() => updateParam("tag", slug)}
                          className="font-body text-[11px] font-bold normal-case tracking-normal"
                        >
                          #{label}
                        </Button>
                      );
                    })}
                  </div>
                </FilterSidebarGroup>
              )}
            </>
          }
        >
          <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
            <p className="font-body text-sm font-bold text-ink-soft">
              <span dir="ltr" className="text-brand-deep">{fmt(filtered.length)}</span>{" "}
              {isFa ? "ویدیو" : "videos"}
            </p>
            {activeFilterCount > 0 && (
              <ClearFiltersButton onClick={resetFilters} label={isFa ? "پاک‌کردن فیلترها" : "Reset filters"} />
            )}
          </div>

          {leadVideo ? (
            <>
              {/* Featured playable video */}
              {(() => {
                const leadVertical = getVertical(leadVideo.vertical);
                const leadColor = getVerticalColor(leadVertical?.color ?? "brand");
                const title = isFa ? leadVideo.titleFa : leadVideo.titleEn;
                const excerpt = isFa ? leadVideo.excerptFa : leadVideo.excerptEn;
                const leadTags = [
                  ...leadVideo.tags.filter((s) => s !== "video"),
                  ...leadVideo.tags.filter((s) => s === "video"),
                ].slice(0, 5);
                const parsed = parseVideoEmbed(leadVideo.videoUrl);
                return (
                  <Surface
                    {...leadColor.data}
                    variant="raised"
                    className="overflow-hidden border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-surface shadow-hard-lg"
                  >
                    <div className="grid gap-0 lg:grid-cols-12">
                      <div className="bg-ink p-3 sm:p-4 lg:col-span-7">
                        {leadVideo.videoUrl ? (
                          <VideoEmbedPlayer
                            url={leadVideo.videoUrl}
                            title={title}
                            poster={leadVideo.cover || undefined}
                            className="border-0 shadow-none"
                          />
                        ) : (
                          <img
                            src={resolveFoodImage(leadVideo.cover, {
                              verticalId: leadVideo.vertical,
                              kind: leadVideo.kind === "recipe" ? "recipe" : "article",
                              slug: leadVideo.slug,
                            })}
                            alt={title}
                            className="aspect-video w-full rounded-base object-cover"
                          />
                        )}
                      </div>
                      <div className="flex flex-col justify-between gap-4 p-5 sm:p-7 lg:col-span-5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="mustard" size="sm" className="font-bold">
                              {t(ui, "featured")}
                            </Badge>
                            <Badge
                              variant="vertical"
                              size="sm"
                              {...leadColor.data}
                              className={cn("font-bold", leadColor.chip)}
                            >
                              {getVerticalDisplayName(leadVideo.vertical, lang as "fa" | "en")}
                            </Badge>
                            <Badge variant="outline" size="sm" className="font-bold">
                              {leadVideo.kind === "recipe"
                                ? isFa
                                  ? "ویدیوی دستور"
                                  : "Recipe video"
                                : isFa
                                  ? "ویدیو"
                                  : "Video"}
                            </Badge>
                          </div>

                          <Link href={leadVideo.href} className="group block">
                            <h2 className="mt-3 font-display text-2xl font-bold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-3xl">
                              {title}
                            </h2>
                            {excerpt && (
                              <p className="body-fa mt-3 line-clamp-3 text-sm leading-7 text-ink-soft sm:text-base">
                                {excerpt}
                              </p>
                            )}
                          </Link>

                          {leadTags.length > 0 && (
                            <div className="mt-4 flex flex-wrap gap-1.5">
                              {leadTags.map((tagSlug) => (
                                <TagChip key={tagSlug} slug={tagSlug} />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-2">
                          <SectionActionLink
                            href={leadVideo.href}
                            label={t(ui, "watch_here")}
                            isFa={isFa}
                          />
                          {parsed && (
                            <Button asChild size="sm" variant="neutral">
                              <a
                                href={parsed.watchUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="gap-1.5 font-body text-xs font-bold normal-case tracking-normal"
                              >
                                <span>
                                  {isFa
                                    ? VIDEO_PLATFORM_LABELS[parsed.platform].fa
                                    : VIDEO_PLATFORM_LABELS[parsed.platform].en}
                                </span>
                                <ExternalLink className="size-3.5" aria-hidden />
                              </a>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Surface>
                );
              })()}

              {restVideos.length > 0 && (
                <>
                  <CatalogPagination pagination={pagination} sticky={false} />
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {pagination.items.map((item) => {
                      const vertical = getVertical(item.vertical);
                      const color = getVerticalColor(vertical?.color ?? "mustard");
                      const title = isFa ? item.titleFa : item.titleEn;
                      const excerpt = isFa ? item.excerptFa : item.excerptEn;
                      const visibleTags = [
                        ...item.tags.filter((s) => s !== "video"),
                        ...item.tags.filter((s) => s === "video"),
                      ].slice(0, 3);
                      const coverSrc = resolveFoodImage(item.cover, {
                        verticalId: item.vertical,
                        kind: item.kind === "recipe" ? "recipe" : "article",
                        slug: item.slug,
                      });
                      const platformLabel = item.platform
                        ? isFa
                          ? VIDEO_PLATFORM_LABELS[item.platform].fa
                          : VIDEO_PLATFORM_LABELS[item.platform].en
                        : isFa
                          ? "ویدیو"
                          : "Video";

                      return (
                        <ByteCard
                          key={item.id}
                          href={item.href}
                          ariaLabel={title}
                          verticalColor={vertical?.color ?? "mustard"}
                          isFa={isFa}
                          photoSrc={coverSrc}
                          photoAlt={title}
                          topStartBadges={
                            <>
                              <Badge
                                variant="vertical"
                                size="sm"
                                {...color.data}
                                className={cn("font-bold shadow-hard-xs", color.chip)}
                              >
                                {getVerticalDisplayName(item.vertical, lang as "fa" | "en")}
                              </Badge>
                              <Badge variant="mustard" size="sm" className="gap-1 font-bold shadow-hard-xs">
                                <Play className="size-3 fill-current" aria-hidden />
                                {platformLabel}
                              </Badge>
                            </>
                          }
                          bottomStartPill={
                            <ByteCardPhotoPill>
                              <Video className="size-3 shrink-0 text-mustard" aria-hidden />
                              <span>
                                {item.kind === "recipe"
                                  ? isFa
                                    ? "ویدیوی دستور"
                                    : "Recipe video"
                                  : isFa
                                    ? "ویدیوی آموزشی"
                                    : "Video guide"}
                              </span>
                            </ByteCardPhotoPill>
                          }
                          title={title}
                          description={excerpt || undefined}
                          footerCta={t(ui, "watch_here")}
                          afterBody={
                            visibleTags.length > 0 ? (
                              <div
                                dir={isFa ? "rtl" : "ltr"}
                                className="mt-2 flex flex-wrap content-start justify-start gap-1.5"
                              >
                                {visibleTags.map((tag) => (
                                  <TagChip key={tag} slug={tag} />
                                ))}
                              </div>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </div>
                  <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
                </>
              )}
            </>
          ) : (
            <Surface variant="dashed" className="p-8 text-center sm:p-12">
              <span className="mx-auto flex size-12 items-center justify-center rounded-base border-2 border-border bg-surface-dim text-brand-deep">
                <Video className="size-5" aria-hidden />
              </span>
              <p className="body-fa mx-auto mt-3 max-w-[52ch] text-sm leading-7 text-ink-soft sm:text-base">
                {t(ui, "empty")}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {activeFilterCount > 0 && (
                  <ClearFiltersButton
                    onClick={resetFilters}
                    label={isFa ? "پاک‌کردن فیلترها" : "Reset filters"}
                  />
                )}
                <SectionActionLink
                  href="/recipes"
                  label={t(ui, "all_recipes")}
                  isFa={isFa}
                />
              </div>
            </Surface>
          )}
        </CatalogSidebarLayout>

        {/* Cross-linked recipes & articles */}
        {(connectedRecipes.length > 0 || connectedArticles.length > 0) && (
          <div className="space-y-10 border-t border-line/70 pt-8">
            {connectedRecipes.length > 0 && (
              <section aria-label={t(ui, "from_recipes")} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2.5 font-display text-xl font-bold sm:text-2xl">
                    <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
                    {t(ui, "from_recipes")}
                  </h2>
                  <SectionActionLink
                    href="/recipes"
                    label={t(ui, "all_recipes")}
                    isFa={isFa}
                  />
                </div>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {connectedRecipes.map((recipe) => (
                    <RecipeCard key={recipe.slug} recipe={recipe} />
                  ))}
                </div>
              </section>
            )}

            {connectedArticles.length > 0 && (
              <section
                aria-label={t(ui, "from_articles")}
                className="space-y-5 border-t border-line/70 pt-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2.5 font-display text-xl font-bold sm:text-2xl">
                    <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
                    {t(ui, "from_articles")}
                  </h2>
                  <SectionActionLink
                    href="/log"
                    label={t(ui, "all_log")}
                    isFa={isFa}
                  />
                </div>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {connectedArticles.map((article) => (
                    <ArticleCard key={article.slug} article={article} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
