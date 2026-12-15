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
import { Clock, Hash, Search, Sparkles } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, normalizeFa, useContent } from "@/data/client";
import { orderVerticals } from "@/lib/vertical-routes";
import { toPersianDigits } from "@/lib/design/numbers";
import { PageHero } from "@/components/layout/page-hero";
import {
  CatalogSidebarLayout,
  FilterSidebarGroup,
  FilterSidebarOption,
} from "@/components/layout/catalog-sidebar-layout";
import { Surface } from "@/components/ui/surface";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ActiveFilterChip, ClearFiltersButton } from "@/components/retro/catalog-filter-controls";
import { SectionActionLink } from "@/components/retro/action-link";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

function formatCount(value: number, isFa: boolean): string {
  return isFa ? toPersianDigits(value.toLocaleString("en-US")) : value.toLocaleString("en-US");
}

export function LogScreen({ articleSearchMatches }: { articleSearchMatches?: string[] } = {}) {
  const { getArticles, getArticleTags, getTags, getVerticals, getVertical, getVerticalDisplayName } = useContent();
  const { t, lang, isFa } = useLanguage();
  const ui = UI.log as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const verticalParam = searchParams.get("vertical") ?? "";
  const queryParam = searchParams.get("q") ?? "";
  const [topicQuery, setTopicQuery] = useState("");
  const selectedTagSlugs = useMemo(() => [...new Set(new URLSearchParams(searchParamsKey).getAll("tag"))], [searchParamsKey]);
  const authorSlug = searchParams.get("author") ?? "";
  const readTime = ["short", "medium", "long"].includes(searchParams.get("reading") ?? "") ? searchParams.get("reading") ?? "" : "";
  const sort = searchParams.get("sort") === "oldest" ? "oldest" : "newest";

  const verticals = orderVerticals(getVerticals());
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
  const activeFilterCount =
    Number(Boolean(queryParam)) +
    Number(Boolean(verticalParam)) +
    Number(Boolean(articleType)) +
    Number(Boolean(readTime)) +
    Number(Boolean(authorSlug)) +
    Number(sort === "oldest") +
    selectedTagSlugs.length;
  const pagination = useCatalogPagination(filtered);
  const activeTypeObj = articleType ? articleTypeTags.find((tag) => tag.slug === articleType) : undefined;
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
      if (!query) return true;
      return [slug, tag?.name_fa ?? "", tag?.name_en ?? ""].some((value) => normalizeFa(value).includes(query));
    })
    .sort((a, b) => Number(selectedTagSlugs.includes(b.slug)) - Number(selectedTagSlugs.includes(a.slug)) || b.count - a.count)
    .slice(0, topicQuery.trim() ? 10 : 8), [selectedTagSlugs, tagCounts, topicQuery, tagsBySlug]);

  const selectTriggerClass = cn(
    "h-11 min-w-0 w-full rounded-base border-2 border-border bg-cream px-3 text-ink shadow-hard-xs transition-colors hover:bg-surface-dim",
    isFa ? "font-body text-xs font-bold" : "font-mono text-[11px] font-bold",
  );
  const selectContentClass = isFa ? "font-body text-xs" : "font-mono text-[11px]";

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        className="[&>div]:2xl:max-w-[1280px] [&>div]:py-4 [&>div]:sm:py-8"
        title={
          <>
            {t(ui, "title")}
            {activeVertical ? (
              <span className="text-ink-soft">
                {" "}
                / {isFa ? activeVertical.name_fa : activeVertical.name_en}
              </span>
            ) : activeTypeObj ? (
              <span className="text-brand-deep">
                {" "}
                / {isFa ? activeTypeObj.name_fa : activeTypeObj.name_en}
              </span>
            ) : null}
          </>
        }
        description={t(ui, "sub")}
      />

      <CatalogStatusStrip kind="articles" count={all.length} lastUpdated={lastUpdated} />

      <main className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6 2xl:max-w-[1280px]">
        <CatalogSidebarLayout
          sidebarTitle={isFa ? "فیلتر مقاله‌ها" : "Filter notes"}
          sidebarLabel={isFa ? "فیلترهای مقاله‌ها" : "Article filters"}
          activeFilterCount={activeFilterCount}
          onClearAll={clearFilters}
          clearLabel={isFa ? "پاک‌کردن فیلترها" : "Clear filters"}
          isFa={isFa}
          resultsSummary={
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="font-body text-xs font-bold text-ink-soft"
            >
              <span dir="ltr" className="text-brand-deep">
                {filtered.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
              </span>{" "}
              {t(ui, "results")}
            </p>
          }
          sidebar={
            <>
              <FilterSidebarGroup title={isFa ? "جست‌وجو" : "Search"}>
                <form key={queryParam} onSubmit={submitQuery} role="search" className="flex gap-1.5">
                  <label htmlFor="article-query" className="sr-only">
                    {isFa ? "جست‌وجو در عنوان، متن، نویسنده و موضوع مقاله‌ها" : "Search article titles, body, authors, and topics"}
                  </label>
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                    <Input
                      id="article-query"
                      name="q"
                      type="search"
                      defaultValue={queryParam}
                      placeholder={isFa ? "عنوان، متن، نویسنده یا موضوع…" : "Title, body, author, topic…"}
                      className="h-10 bg-cream ps-9 pe-2 font-body text-xs"
                    />
                  </div>
                  <Button type="submit" variant="mustard" size="icon" className="h-10 w-10 shrink-0">
                    <Search className="size-4" aria-hidden />
                    <span className="sr-only">{isFa ? "جست‌وجو" : "Search"}</span>
                  </Button>
                </form>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "مرتب‌سازی" : "Sort order"}>
                <Select
                  dir={isFa ? "rtl" : "ltr"}
                  value={sort}
                  onValueChange={(value) => setParam("sort", value === "newest" ? "" : value)}
                >
                  <SelectTrigger aria-label={isFa ? "ترتیب نمایش مقاله‌ها" : "Article order"} className={selectTriggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={selectContentClass}>
                    <SelectItem value="newest">{isFa ? "تازه‌تر" : "Newest"}</SelectItem>
                    <SelectItem value="oldest">{isFa ? "قدیمی‌تر" : "Oldest"}</SelectItem>
                  </SelectContent>
                </Select>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "دسته‌بندی مقاله‌ها" : "Article categories"}>
                <div role="group" aria-label={isFa ? "دسته‌بندی مقاله‌ها" : "Article categories"} className="space-y-1.5">
                  <FilterSidebarOption
                    active={!articleType}
                    ariaPressed={!articleType}
                    onClick={() => setParam("type", "")}
                    label={isFa ? "همهٔ مطالب" : "All categories"}
                  />
                  {articleTypeTags.map((tag) => {
                    const active = articleType === tag.slug;
                    const count = articleTypeCounts.get(tag.slug) ?? 0;
                    const meta = getArticleTypeMeta(tag.slug);
                    return (
                      <FilterSidebarOption
                        key={tag.slug}
                        active={active}
                        ariaPressed={active}
                        onClick={() => setParam("type", active ? "" : tag.slug)}
                        leading={meta ? <ArticleTypeIcon icon={meta.icon} className="size-3.5 shrink-0" /> : undefined}
                        label={isFa ? tag.name_fa : tag.name_en}
                        count={count > 0 ? formatCount(count, isFa) : undefined}
                      />
                    );
                  })}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={t(UI.recipes as Record<string, string>, "filter_world")}>
                <div role="radiogroup" aria-label={t(UI.recipes as Record<string, string>, "filter_world")} className="space-y-1.5">
                  <FilterSidebarOption
                    role="radio"
                    active={!verticalParam}
                    ariaChecked={!verticalParam}
                    label={t(ui, "all_topics")}
                    count={formatCount(all.length, isFa)}
                    onClick={() => pickWorld("")}
                  />
                  {populated.map((vertical) => {
                    const active = verticalParam === vertical.id;
                    const vc = getVerticalColor(vertical.color);
                    const count = counts.get(vertical.id) ?? 0;
                    return (
                      <FilterSidebarOption
                        key={vertical.id}
                        role="radio"
                        active={active}
                        ariaChecked={active}
                        dataAttrs={vc.data}
                        onClick={() => pickWorld(active ? "" : vertical.id)}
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
                        label={isFa ? vertical.name_fa : vertical.name_en}
                        count={formatCount(count, isFa)}
                      />
                    );
                  })}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "زمان مطالعه و نویسنده" : "Reading time & author"}>
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="block font-body text-[11px] font-bold text-ink-soft">
                      {isFa ? "زمان مطالعه" : "Reading time"}
                    </label>
                    <Select
                      dir={isFa ? "rtl" : "ltr"}
                      value={readTime || "all"}
                      onValueChange={(value) => setParam("reading", value === "all" ? "" : value)}
                    >
                      <SelectTrigger aria-label={isFa ? "زمان مطالعه" : "Reading time"} className={selectTriggerClass}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={selectContentClass}>
                        <SelectItem value="all">{isFa ? "مطالعه: همه" : "Read: Any"}</SelectItem>
                        <SelectItem value="short">{isFa ? "تا ۵ دقیقه" : "Up to 5m"}</SelectItem>
                        <SelectItem value="medium">{isFa ? "۶ تا ۱۰ دقیقه" : "6–10m"}</SelectItem>
                        <SelectItem value="long">{isFa ? "بیش از ۱۰ دقیقه" : "Over 10m"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {authors.length > 0 && (
                    <div className="space-y-1">
                      <label htmlFor="article-author" className="block font-body text-[11px] font-bold text-ink-soft">
                        {isFa ? "نویسنده" : "Author"}
                      </label>
                      <Select
                        dir={isFa ? "rtl" : "ltr"}
                        value={authorSlug || "all"}
                        onValueChange={(value) => setParam("author", value === "all" ? "" : value)}
                      >
                        <SelectTrigger id="article-author" aria-label={isFa ? "نویسنده" : "Author"} className={selectTriggerClass}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className={selectContentClass}>
                          <SelectItem value="all">{isFa ? "همهٔ نویسنده‌ها" : "All authors"}</SelectItem>
                          {authors.map((author) => (
                            <SelectItem key={author.slug} value={author.slug}>
                              {author.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup
                title={isFa ? "موضوع و برچسب" : "Topics & tags"}
                icon={<Hash className="size-3.5 text-brand-deep" aria-hidden />}
              >
                <Input
                  id="article-topic"
                  type="search"
                  value={topicQuery}
                  onChange={(event) => setTopicQuery(event.target.value)}
                  placeholder={isFa ? "موضوعی مثل نان، سلامت…" : "Search topics like bread or health…"}
                  className="h-9 bg-cream px-2.5 font-body text-xs"
                />
                <div className="grid max-h-48 gap-1.5 overflow-y-auto pe-1" role="group" aria-label={isFa ? "نتایج موضوع‌ها" : "Topic matches"}>
                  {topicOptions.map(({ slug, count, tag }) => (
                    <FacetOption
                      key={slug}
                      checked={selectedTagSlugs.includes(slug)}
                      onChange={() => toggleTag(slug)}
                      label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}
                      count={count}
                    />
                  ))}
                  {topicQuery.trim() && topicOptions.length === 0 && (
                    <span className="text-xs text-ink-soft">
                      {isFa ? "موضوعی با این نام پیدا نشد." : "No matching topics."}
                    </span>
                  )}
                </div>
              </FilterSidebarGroup>
            </>
          }
        >
          {/* Active topic filter chips */}
          {selectedTagSlugs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedTagSlugs.map((slug) => {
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
              })}
            </div>
          )}

          {/* Results header + Pagination + Article Grid */}
          <section id="catalog-results" className="scroll-mt-28 bg-cream">
            <div className="mb-3 hidden flex-wrap items-center justify-between gap-3 lg:flex">
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className={cn(
                  "text-ink-soft",
                  isFa ? "font-body text-sm font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
                )}
              >
                <span dir="ltr" className="text-brand-deep">
                  {filtered.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
                </span>{" "}
                {t(ui, "results")}
              </p>
              {hasFilters && <ClearFiltersButton onClick={clearFilters} label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"} />}
            </div>

            <CatalogPagination pagination={pagination} sticky={false} />

            {filtered.length > 0 ? (
              <>
                {leadArticle && (
                  <Surface
                    {...leadColor.data}
                    variant="raised"
                    interactive
                    className="group relative mt-5 mb-8 overflow-hidden border-2 border-border border-s-4 border-s-[var(--vertical-primary)]"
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
                          aspect="aspect-[4/3] md:h-full md:aspect-auto"
                          className="h-full rounded-none border-0 [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-[1.05] motion-reduce:transform-none motion-reduce:transition-none"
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
                          <SectionActionLink
                            href={`/log/${leadArticle.slug}`}
                            label={t(ui, "read_note")}
                            isFa={isFa}
                          />
                        </div>
                      </div>
                    </div>
                  </Surface>
                )}

                {leadArticle && gridArticles.length > 0 && (
                  <div className="mt-5 mb-4 flex items-center gap-3">
                    <h2 className="font-display text-lg font-bold text-ink">{t(ui, "more_notes")}</h2>
                    <span className="h-0.5 flex-1 bg-line" aria-hidden />
                  </div>
                )}

                {gridArticles.length > 0 && (
                  <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-3">
                    {gridArticles.map((article) => (
                      <ArticleCard key={article.slug} article={article} />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <Surface variant="dashed" className="mt-5 flex flex-col items-center px-6 py-14 text-center">
                <PixelCrumb size={110} />
                <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                  {t(ui, "empty")}
                </p>
                {hasFilters && <ClearFiltersButton onClick={clearFilters} label={isFa ? "پاک‌کردن فیلترها" : "Clear filters"} className="mt-5" />}
              </Surface>
            )}

            {pagination.pageCount > 1 && (
              <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
            )}
          </section>
        </CatalogSidebarLayout>
      </main>
    </div>
  );
}
