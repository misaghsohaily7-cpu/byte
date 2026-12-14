"use client";

/**
 * /log — THE BYTE LOG: editorial notes directory (R2: real server route —
 * metadata lives in the page).
 * LOG.SYS terminal strip · world filter chips (?vertical=) + tag filter
 * chips (?tag=) in the URL — same contract as /recipes · date-desc cards
 * with reading time · CRUMB empty state.
 */

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpenText, CalendarDays, Clock, FileText, Hash, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, normalizeFa, useContent } from "@/data/client";
import { PageHero } from "@/components/layout/page-hero";
import { Surface } from "@/components/ui/surface";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ActiveFilterChip, ClearFiltersButton } from "@/components/retro/catalog-filter-controls";
import { ArticleCard } from "@/components/retro/article-card";
import { ImageFrame } from "@/components/retro/image-frame";
import { TagChip } from "@/components/retro/tag-chip";
import { FavoriteButton } from "@/components/retro/favorite-button";
import { FacetOption } from "@/components/retro/facet-option";
import { ArticleTypeIcon } from "@/components/retro/article-type-badge";
import { ARTICLE_TYPES, getArticleTypeMeta } from "@/lib/article-types";
import { matchesArticleFilters } from "@/lib/public-content-filters";
import { latestContentUpdate } from "@/lib/catalog-last-updated";
import { getVerticalColor } from "@/lib/vertical-colors";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { AuthorBadge } from "@/components/public/author-badge";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function LogScreen({ articleSearchMatches }: { articleSearchMatches?: string[] } = {}) {
  const { getArticles, getArticleTags, getTags, getVerticals, getVertical, getVerticalDisplayName } = useContent();
  const { t, lang, isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const ui = UI.log as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const verticalParam = searchParams.get("vertical") ?? "";
  const queryParam = searchParams.get("q") ?? "";
  const [topicQuery, setTopicQuery] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const selectedTagSlugs = useMemo(() => [...new Set(new URLSearchParams(searchParamsKey).getAll("tag"))], [searchParamsKey]);
  const authorSlug = searchParams.get("author") ?? "";
  const readTime = ["short", "medium", "long"].includes(searchParams.get("reading") ?? "") ? searchParams.get("reading") ?? "" : "";
  const sort = searchParams.get("sort") === "oldest" ? "oldest" : "newest";

  const verticals = getVerticals();
  const activeVertical = verticals.find((v) => v.id === verticalParam);
  const allTags = useMemo(() => getTags(), [getTags]);
  const tagsBySlug = useMemo(() => new Map(allTags.map((tag) => [tag.slug, tag])), [allTags]);
  const articleTypeTags = useMemo(() => {
    const knownSlugs = new Set<string>(ARTICLE_TYPES.map((t) => t.slug));
    const canonical = ARTICLE_TYPES.map((meta) => {
      const dbTag = tagsBySlug.get(meta.slug);
      return {
        slug: meta.slug,
        name_fa: dbTag?.name_fa || meta.nameFa,
        name_en: dbTag?.name_en || meta.nameEn,
        icon: meta.icon,
      };
    });
    const extra = allTags
      .filter((tag) => tag.group === "article-type" && !knownSlugs.has(tag.slug))
      .map((tag) => ({
        slug: tag.slug,
        name_fa: tag.name_fa,
        name_en: tag.name_en,
        icon: "newspaper" as const,
      }));
    return [...canonical, ...extra];
  }, [allTags, tagsBySlug]);
  const requestedArticleType = searchParams.get("type") ?? "";
  const articleType = articleTypeTags.some((tag) => tag.slug === requestedArticleType) ? requestedArticleType : "";
  const tagCounts = useMemo(() => getArticleTags(), [getArticleTags]);

  /** articles are date-desc out of the data layer */
  const all = useMemo(() => getArticles(), [getArticles]);
  const lastUpdated = useMemo(() => latestContentUpdate(all.map((article) => article.updated_at)), [all]);
  const authors = useMemo(() => {
    const bySlug = new Map<string, { slug: string; name: string }>();
    for (const article of all) if (article.author?.slug) bySlug.set(article.author.slug, { slug: article.author.slug, name: article.author.name });
    return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name, isFa ? "fa" : "en"));
  }, [all, isFa]);

  /** per-world counts for the chips (over ALL articles, not the filtered set) */
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of all) map.set(a.vertical, (map.get(a.vertical) ?? 0) + 1);
    return map;
  }, [all]);
  const articleTypeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const article of all) {
      for (const slug of article.tags) {
        if (tagsBySlug.get(slug)?.group === "article-type") map.set(slug, (map.get(slug) ?? 0) + 1);
      }
    }
    return map;
  }, [all, tagsBySlug]);

  /** worlds that actually have notes — worlds without get no chip */
  const populated = verticals.filter((v) => (counts.get(v.id) ?? 0) > 0);
  const serverSearchMatches = useMemo(() => articleSearchMatches ? new Set(articleSearchMatches) : null, [articleSearchMatches]);

  const filtered = useMemo(() => all.filter((article) => {
    const minutes = getReadingMinutes(article, isFa ? "fa" : "en");
    const readTimeMatches = readTime === "short" ? minutes <= 5
      : readTime === "medium" ? minutes >= 6 && minutes <= 10
        : readTime === "long" ? minutes >= 11 : true;
    const facetsMatch = matchesArticleFilters(article, {
      query: "",
      tagSlugs: selectedTagSlugs,
      articleType,
      vertical: verticalParam,
      authorSlug,
    }, tagsBySlug, minutes);
    const queryMatches = !queryParam || (serverSearchMatches
      ? serverSearchMatches.has(article.slug)
      : matchesArticleFilters(article, { query: queryParam }, tagsBySlug, minutes));
    return readTimeMatches && facetsMatch && queryMatches;
  }).sort((a, b) => sort === "oldest"
    ? a.publish_date.localeCompare(b.publish_date)
    : b.publish_date.localeCompare(a.publish_date)), [all, isFa, readTime, queryParam, selectedTagSlugs, articleType, verticalParam, authorSlug, sort, tagsBySlug, serverSearchMatches]);

  const hasFilters = Boolean(queryParam || verticalParam || selectedTagSlugs.length || authorSlug || readTime || articleType || sort === "oldest");
  const pagination = useCatalogPagination(filtered);
  const activeFilterCount = Number(Boolean(queryParam || verticalParam || authorSlug || readTime || articleType || sort === "oldest")) + selectedTagSlugs.length;
  const showFeaturedLead = !hasFilters && pagination.page === 1 && pagination.items.length > 0;
  const leadArticle = showFeaturedLead ? pagination.items[0] : null;
  const gridArticles = showFeaturedLead ? pagination.items.slice(1) : pagination.items;
  const leadVertical = leadArticle ? getVertical(leadArticle.vertical) : undefined;
  const leadColor = getVerticalColor(leadVertical?.color ?? "mustard");
  const leadDate = leadArticle
    ? new Date(leadArticle.publish_date).toLocaleDateString(isFa ? "fa-IR" : "en-US")
    : "";
  const leadTags = leadArticle ? [...new Set(leadArticle.tags)].slice(0, 3) : [];

  /** filter state IS the URL (replace — back button stays on the unfiltered log) */
  function replaceParams(next: URLSearchParams) {
    next.delete("page");
    if (searchParams.has("pageSize") && !next.has("pageSize")) next.set("pageSize", searchParams.get("pageSize")!);
    const qs = next.toString();
    router.replace(`${qs ? `${pathname}?${qs}` : pathname}#catalog-results`);
  }

  function pickWorld(id: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (id) next.set("vertical", id);
    else next.delete("vertical");
    replaceParams(next);
  }

  function toggleTag(tag: string) {
    const next = new URLSearchParams(searchParams.toString());
    const selected = next.getAll("tag");
    next.delete("tag");
    const updated = selected.includes(tag) ? selected.filter((item) => item !== tag) : [...selected, tag];
    updated.sort((a, b) => a.localeCompare(b));
    updated.forEach((item) => next.append("tag", item));
    replaceParams(next);
  }

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    replaceParams(next);
  }

  function clearFilters() {
    setTopicQuery("");
    replaceParams(new URLSearchParams());
  }

  function submitQuery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setParam("q", String(new FormData(event.currentTarget).get("q") ?? "").trim());
  }

  const topicOptions = useMemo(() => tagCounts
    .map(({ tag: slug, count }) => ({ slug, count, tag: tagsBySlug.get(slug) }))
    .filter(({ slug, tag }) => {
      if (tag?.group === "article-type") return false;
      const query = normalizeFa(topicQuery);
      if (!query) return false;
      return [slug, tag?.name_fa ?? "", tag?.name_en ?? ""].some((value) => normalizeFa(value).includes(query));
    })
    .slice(0, 8), [tagCounts, topicQuery, tagsBySlug]);

  const filterLabelClass = isFa
    ? "font-body text-xs font-semibold text-ink-soft"
    : "font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft";
  const selectTriggerClass = cn(
    "h-11 min-w-0 w-full surface-raised-sm px-3 text-ink hover:bg-surface-dim",
    isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] font-bold",
  );
  const selectContentClass = isFa ? "font-body text-xs" : "font-mono text-[10px]";

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        className="[&>div]:2xl:max-w-[1280px]"
        title={
          <>
            {t(ui, "title")}
            {activeVertical ? (
              <span className="text-ink-soft">
                {" "}
                / {isFa ? activeVertical.name_fa : activeVertical.name_en}
              </span>
            ) : null}
          </>
        }
        description={t(ui, "sub")}
      />

      <CatalogStatusStrip kind="articles" count={all.length} lastUpdated={lastUpdated} />

      {/* ---------------- sticky editorial blog navbar ---------------- */}
      <nav
        aria-label={t(ui, "back_log")}
        className="sticky top-[var(--site-header-h)] z-30 border-b border-line bg-cream"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:gap-3 sm:px-6 sm:py-2.5 2xl:max-w-[1280px]">
          <div
            role="tablist"
            aria-label={t(UI.recipes as Record<string, string>, "filter_world")}
            className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5 pe-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!verticalParam}
              onClick={() => pickWorld("")}
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-base border-2 px-3 py-1.5 text-xs font-bold transition-colors",
                !verticalParam
                  ? "border-border bg-mustard text-ink-on-accent shadow-hard-sm"
                  : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink",
              )}
            >
              {t(ui, "all_topics")}
            </button>
            {populated.map((vertical) => {
              const active = verticalParam === vertical.id;
              const vColor = getVerticalColor(vertical.color);
              return (
                <button
                  key={vertical.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  {...vColor.data}
                  onClick={() => pickWorld(active ? "" : vertical.id)}
                  className={cn(
                    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-base border-2 px-3 py-1.5 text-xs font-bold transition-colors",
                    active
                      ? "border-border bg-surface text-ink shadow-hard-sm"
                      : "border-line bg-surface/80 text-ink-soft hover:border-border hover:text-ink",
                  )}
                >
                  <span className="size-2 shrink-0 rounded-full bg-[var(--vertical-primary)]" aria-hidden />
                  <span>{isFa ? vertical.name_fa : vertical.name_en}</span>
                  <span className="rounded-sm bg-surface-dim px-1.5 py-0.5 text-[10px] font-bold text-ink-soft" dir="ltr">
                    {(counts.get(vertical.id) ?? 0).toLocaleString(isFa ? "fa-IR" : "en-US")}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-1.5 xl:flex">
              {articleTypeTags.slice(0, 3).map((tag) => {
                const active = articleType === tag.slug;
                return (
                  <button
                    key={tag.slug}
                    type="button"
                    onClick={() => setParam("type", active ? "" : tag.slug)}
                    className={cn(
                      "inline-flex items-center rounded-base border px-2.5 py-1 text-[11px] font-bold transition-colors",
                      active
                        ? "border-border bg-brand text-surface shadow-hard-sm"
                        : "border-line bg-surface-dim text-ink-soft hover:border-border hover:text-ink",
                    )}
                  >
                    {isFa ? tag.name_fa : tag.name_en}
                  </button>
                );
              })}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setMobileFiltersOpen(true);
                requestAnimationFrame(() => {
                  document.getElementById("article-filter-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  document.getElementById("article-query")?.focus();
                });
              }}
              className="h-9 min-h-9 gap-1.5 px-2.5 text-xs font-bold"
            >
              <Search className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{t(ui, "filter_trigger")}</span>
            </Button>
          </div>
        </div>
      </nav>

      {/* Prominent article category filter bar (اخبار، آموزشی، تبلیغاتی، علم غذا، بررسی، ویدیو...) */}
      <div className="border-b border-line/70 bg-surface">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2 pe-4 sm:px-6 sm:py-2.5 2xl:max-w-[1280px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="hidden shrink-0 font-body text-xs font-bold text-ink-soft sm:inline">
            {isFa ? "دسته‌بندی:" : "Category:"}
          </span>
          <button
            type="button"
            onClick={() => setParam("type", "")}
            className={cn(
              "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors",
              !articleType
                ? "border-border bg-mustard text-ink-on-accent shadow-hard-xs"
                : "border-line bg-cream text-ink-soft hover:border-border hover:text-ink",
            )}
          >
            {isFa ? "همهٔ مطالب" : "All categories"}
          </button>
          {articleTypeTags.map((tag) => {
            const active = articleType === tag.slug;
            const count = articleTypeCounts.get(tag.slug) ?? 0;
            const meta = getArticleTypeMeta(tag.slug);
            return (
              <button
                key={tag.slug}
                type="button"
                aria-pressed={active}
                onClick={() => setParam("type", active ? "" : tag.slug)}
                className={cn(
                  "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors",
                  active
                    ? "border-border bg-brand-deep text-surface shadow-hard-xs"
                    : "border-line bg-cream text-ink hover:border-border hover:bg-surface-dim",
                )}
              >
                {meta && <ArticleTypeIcon icon={meta.icon} className="size-3.5 shrink-0" />}
                <span>{isFa ? tag.name_fa : tag.name_en}</span>
                {count > 0 && (
                  <span dir="ltr" className="rounded-sm bg-surface/20 px-1 text-[10px] opacity-80">
                    {count.toLocaleString(isFa ? "fa-IR" : "en-US")}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search the full article text; facets remain URL-shareable. */}
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-4 px-4 py-4 sm:gap-5 sm:px-6 sm:py-5 2xl:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-[calc(var(--site-header-h)+4.25rem)] lg:max-h-[calc(100dvh-var(--site-header-h)-5.25rem)] lg:self-start lg:overflow-y-auto lg:pe-1 lg:pb-1 lg:row-start-1">
          <Button
            type="button"
            variant="outline"
            aria-expanded={mobileFiltersOpen}
            aria-controls="article-filter-panel"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            className="min-h-12 w-full justify-between px-4 text-start text-xs font-bold lg:hidden"
          >
            <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" aria-hidden />{isFa ? "فیلتر مقاله‌ها" : "Article filters"}</span>
            <span className={cn("text-ink-soft", isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px]")}>{activeFilterCount ? `${activeFilterCount.toLocaleString(isFa ? "fa-IR" : "en-US")} ${isFa ? "فعال" : "active"}` : (isFa ? "همه" : "All")}</span>
          </Button>
          <div id="article-filter-panel" className={`${mobileFiltersOpen ? "block" : "hidden"} mt-3 lg:mt-0 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-1`}>
        <div className="space-y-3 rounded-base border-2 border-border bg-surface p-3 shadow-shadow sm:p-4">
          <div className="flex flex-col gap-2">
            <form key={queryParam} onSubmit={submitQuery} role="search" className="flex min-w-0 flex-1 gap-2">
              <label htmlFor="article-query" className="sr-only">{isFa ? "جست‌وجو در عنوان، متن، نویسنده و موضوع مقاله‌ها" : "Search article titles, body, authors, and topics"}</label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                <Input id="article-query" name="q" type="search" defaultValue={queryParam} placeholder={isFa ? "عنوان، متن مقاله، نویسنده یا موضوع را جست‌وجو کن" : "Search article text, author, or topic"} className="h-12 ps-10 pe-3 font-body text-sm" />
              </div>
              <Button type="submit" variant="mustard" className={cn("min-h-12 h-12 shrink-0 px-3", isFa ? "font-body text-xs font-bold" : "text-[10px]")}>
                <Search className="size-4" aria-hidden />{isFa ? "جست‌وجو" : "Search"}
              </Button>
            </form>

            <div className="grid gap-2.5">
              <label className={cn("grid min-w-0 grid-cols-1 items-start gap-1.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-center sm:gap-3", filterLabelClass)}>
                <span className="inline-flex items-center gap-1.5"><FileText className="size-4 shrink-0" aria-hidden />{isFa ? "نوع مقاله" : "Article type"}</span>
                <Select dir={isFa ? "rtl" : "ltr"} value={articleType || "all"} onValueChange={(value) => setParam("type", value === "all" ? "" : value)}>
                  <SelectTrigger id="article-type" dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "نوع مقاله" : "Article type"} className={selectTriggerClass}><SelectValue /></SelectTrigger>
                  <SelectContent className={selectContentClass}>
                    <SelectItem value="all">{isFa ? "همهٔ انواع" : "All types"}</SelectItem>
                    {articleTypeTags.map((tag) => <SelectItem key={tag.slug} value={tag.slug}>{isFa ? tag.name_fa : tag.name_en} · {(articleTypeCounts.get(tag.slug) ?? 0).toLocaleString(isFa ? "fa-IR" : "en-US")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className={cn("grid min-w-0 grid-cols-1 items-start gap-1.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-center sm:gap-3", filterLabelClass)}>
                <span className="inline-flex items-center gap-1.5"><BookOpenText className="size-4 shrink-0" aria-hidden />{isFa ? "زمان مطالعه" : "Reading time"}</span>
                <Select dir={isFa ? "rtl" : "ltr"} value={readTime || "all"} onValueChange={(value) => setParam("reading", value === "all" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "زمان مطالعه" : "Reading time"} className={selectTriggerClass}><SelectValue /></SelectTrigger>
                  <SelectContent className={selectContentClass}>
                    <SelectItem value="all">{isFa ? "همه" : "Any"}</SelectItem>
                    <SelectItem value="short">{isFa ? "تا ۵ دقیقه" : "Up to 5m"}</SelectItem>
                    <SelectItem value="medium">{isFa ? "۶ تا ۱۰ دقیقه" : "6–10m"}</SelectItem>
                    <SelectItem value="long">{isFa ? "بیش از ۱۰ دقیقه" : "Over 10m"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className={cn("grid min-w-0 grid-cols-1 items-start gap-1.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-center sm:gap-3", filterLabelClass)}>
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 shrink-0" aria-hidden />{isFa ? "ترتیب" : "Sort"}</span>
                <Select dir={isFa ? "rtl" : "ltr"} value={sort} onValueChange={(value) => setParam("sort", value === "newest" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "ترتیب نمایش مقاله‌ها" : "Article order"} className={selectTriggerClass}><SelectValue /></SelectTrigger>
                  <SelectContent className={selectContentClass}>
                    <SelectItem value="newest">{isFa ? "تازه‌تر" : "Newest"}</SelectItem>
                    <SelectItem value="oldest">{isFa ? "قدیمی‌تر" : "Oldest"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("me-1", isFa ? "font-body text-xs font-semibold text-ink-soft" : "font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft")}>{t(UI.recipes as Record<string, string>, "filter_world")}:</span>
            <div className="grid w-full gap-1.5" role="radiogroup" aria-label={t(UI.recipes as Record<string, string>, "filter_world")}>
              <FacetOption type="radio" name="article-vertical" checked={!verticalParam} onChange={() => pickWorld("")} label={t(UI.recipes as Record<string, string>, "filter_all")} />
              {populated.map((vertical) => <FacetOption key={vertical.id} type="radio" name="article-vertical" checked={verticalParam === vertical.id} onChange={() => pickWorld(vertical.id)} label={isFa ? vertical.name_fa : vertical.name_en} count={counts.get(vertical.id) ?? 0} />)}
            </div>
          </div>

          <div className="grid gap-2 border-t border-line pt-2">
            <label className={cn("grid min-w-0 grid-cols-1 items-start gap-1.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-center sm:gap-3", filterLabelClass)}>
              <span>{isFa ? "نویسنده" : "Author"}</span>
              <Select dir={isFa ? "rtl" : "ltr"} value={authorSlug || "all"} onValueChange={(value) => setParam("author", value === "all" ? "" : value)}>
                <SelectTrigger id="article-author" dir={isFa ? "rtl" : "ltr"} className={selectTriggerClass}><SelectValue /></SelectTrigger>
                <SelectContent className={cn("border-2 border-ink", selectContentClass)}>
                  <SelectItem value="all">{isFa ? "همهٔ نویسنده‌ها" : "All authors"}</SelectItem>
                  {authors.map((author) => <SelectItem key={author.slug} value={author.slug}>{author.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            {hasFilters && (
              <ClearFiltersButton
                onClick={clearFilters}
                label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"}
                className="ms-auto"
              />
            )}
          </div>

          <Accordion type="single" collapsible variant="subtle">
            <AccordionItem value="topic-filters">
              <AccordionTrigger className={isFa ? "font-body text-xs font-bold" : "font-mono text-[10px] font-bold uppercase tracking-widest"}>
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-brand-deep" aria-hidden />
                  {isFa ? "فیلتر موضوع‌ها" : "Filter by topics"}
                  <span className="text-ink-soft">{selectedTagSlugs.length.toLocaleString(isFa ? "fa-IR" : "en-US")}</span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-3 border-t border-line pt-3">
                  <label htmlFor="article-topic" className={cn("flex items-center gap-2", isFa ? "font-body text-xs font-semibold text-ink-soft" : "font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft")}><Hash className="size-4 text-brand-deep" aria-hidden />{isFa ? "موضوع؛ نتایج باید همهٔ انتخاب‌ها را داشته باشند" : "Topics; results must include all selections"}</label>
                  <Input id="article-topic" type="search" value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} placeholder={isFa ? "موضوعی مثل نان، سلامت…" : "Search topics like bread or health…"} className="h-11 max-w-xl px-3 font-body text-sm" />
                  {topicQuery.trim() && <div className="grid gap-1.5" role="group" aria-label={isFa ? "نتایج موضوع‌ها" : "Topic matches"}>
                    {topicOptions.map(({ slug, count, tag }) => <FacetOption key={slug} checked={selectedTagSlugs.includes(slug)} onChange={() => toggleTag(slug)} label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug} count={count} />)}
                    {topicOptions.length === 0 && <span className="text-xs text-ink-soft">{isFa ? "موضوعی با این نام پیدا نشد." : "No matching topics."}</span>}
                  </div>}
                  {selectedTagSlugs.length > 0 && <div className="flex flex-wrap gap-1.5">{selectedTagSlugs.map((slug) => {
                    const tag = tagsBySlug.get(slug);
                    const label = isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug;
                    return (
                      <ActiveFilterChip
                        key={slug}
                        tone="brand"
                        label={label}
                        onRemove={() => toggleTag(slug)}
                        ariaLabel={`${isFa ? "حذف موضوع انتخاب‌شده" : "Remove selected topic"}: ${label}`}
                      />
                    );
                  })}</div>}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
          </div>
        </aside>

      {/* ---------------- results ---------------- */}
      <section id="catalog-results" className="order-2 min-w-0 scroll-mt-32 bg-cream lg:order-1 lg:col-start-1 lg:row-start-1">
        <div className="w-full py-3 md:py-5">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status" aria-live="polite" aria-atomic="true" className={cn("text-ink-soft", isFa ? "font-body text-sm font-bold" : "font-mono text-xs font-bold uppercase tracking-widest")}>
            <span dir="ltr" className="text-brand-deep">
              {filtered.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
            </span>{" "}
            {t(ui, "results")}
          </p>
          {hasFilters && <ClearFiltersButton onClick={clearFilters} label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"} />}
          </div>

          <CatalogPagination pagination={pagination} />
          {filtered.length > 0 ? (
            <>
              {leadArticle && (
                <Surface
                  {...leadColor.data}
                  variant="raised"
                  interactive
                  className="group relative mb-8 overflow-hidden border-2 border-border"
                >
                  <FavoriteButton slug={leadArticle.slug} type="article" />
                  <div className="grid items-stretch md:grid-cols-[1.08fr_1fr]">
                    <Link
                      href={`/log/${leadArticle.slug}`}
                      aria-label={isFa ? leadArticle.title_fa : leadArticle.title_en}
                      className="block overflow-hidden border-b-2 border-border md:border-b-0 md:border-e-2"
                    >
                      <ImageFrame
                        src={resolveFoodImage(leadArticle.cover, {
                          verticalId: leadArticle.vertical,
                          kind: "article",
                          slug: leadArticle.slug,
                        })}
                        alt={isFa ? leadArticle.title_fa : leadArticle.title_en}
                        label={`${leadArticle.slug.toUpperCase()}.SVG`}
                        aspect="aspect-[4/3] md:h-full md:aspect-auto"
                        className="h-full rounded-none border-0 [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-[1.05]"
                      />
                    </Link>
                    <div className="flex min-w-0 flex-col justify-between p-5 sm:p-6">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="mustard" className="gap-1 px-2.5 py-0.5 text-[11px] font-bold">
                            <Sparkles className="size-3" aria-hidden />
                            {t(ui, "featured_badge")}
                          </Badge>
                          <span className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-dim px-2 py-0.5 text-[11px] font-bold text-ink">
                            <span className="size-1.5 rounded-full bg-[var(--vertical-primary)]" aria-hidden />
                            {getVerticalDisplayName(leadArticle.vertical, lang as "fa" | "en")}
                          </span>
                        </div>

                        <Link href={`/log/${leadArticle.slug}`} className="mt-3 block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                          <h2 className="font-display text-2xl font-bold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-3xl">
                            {isFa ? leadArticle.title_fa : leadArticle.title_en}
                          </h2>
                          <p className="body-fa mt-3 line-clamp-3 text-sm leading-7 text-ink-soft sm:text-base sm:leading-8">
                            {isFa ? leadArticle.excerpt_fa : leadArticle.excerpt_en}
                          </p>
                        </Link>

                        {leadArticle.author && (
                          <div className="mt-4">
                            <AuthorBadge author={leadArticle.author} />
                          </div>
                        )}

                        {leadTags.length > 0 && (
                          <div dir={isFa ? "rtl" : "ltr"} className="mt-4 flex flex-wrap gap-1.5">
                            {leadTags.map((tag) => (
                              <TagChip key={tag} slug={tag} className="article-card-tag" />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <div
                          className={cn(
                            "flex items-center gap-2 text-ink-soft",
                            isFa ? "font-body text-xs font-medium" : "font-mono text-[11px]",
                          )}
                        >
                          <span dir="ltr">{leadDate}</span>
                          <span aria-hidden>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5 text-brand-deep" aria-hidden />
                            {formatRecipeDuration(getReadingMinutes(leadArticle, lang), isFa)} {isFa ? "مطالعه" : "read"}
                          </span>
                        </div>
                        <Link
                          href={`/log/${leadArticle.slug}`}
                          className="inline-flex items-center gap-1.5 rounded-base border-2 border-border bg-mustard px-3.5 py-2 text-xs font-bold text-ink-on-accent shadow-hard-sm transition-transform group-hover:-translate-y-0.5"
                        >
                          {t(ui, "read_note")}
                          <Arrow className="size-3.5 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" aria-hidden />
                        </Link>
                      </div>
                    </div>
                  </div>
                </Surface>
              )}

              {leadArticle && gridArticles.length > 0 && (
                <div className="mb-4 flex items-center gap-3">
                  <h2 className="font-display text-lg font-bold text-ink">{t(ui, "more_notes")}</h2>
                  <span className="h-0.5 flex-1 bg-line" aria-hidden />
                </div>
              )}

              {gridArticles.length > 0 && (
                <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
                  {gridArticles.map((article) => (
                    <ArticleCard key={article.slug} article={article} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <Surface variant="dashed" className="flex flex-col items-center px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {t(ui, "empty")}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_NOTE</p>
            </Surface>
          )}
          <CatalogPagination pagination={pagination} showPageSize={false} />
        </div>
      </section>
      </div>
    </div>
  );
}
