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
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BookOpenText, CalendarDays, FileText, Hash, Search, SlidersHorizontal, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getReadingMinutes, normalizeFa, useContent } from "@/data/client";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ArticleCard } from "@/components/retro/article-card";
import { PlaylistShelf } from "@/components/retro/playlist-shelf";
import { FacetOption } from "@/components/retro/facet-option";
import { matchesArticleFilters } from "@/lib/public-content-filters";
import { latestContentUpdate } from "@/lib/catalog-last-updated";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function LogScreen({ articleSearchMatches }: { articleSearchMatches?: string[] } = {}) {
  const { getArticles, getArticleTags, getTags, getVerticals } = useContent();
  const { t, isFa } = useLanguage();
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
  const articleTypeTags = useMemo(
    () => allTags.filter((tag) => tag.group === "article-type").sort((a, b) => (isFa ? a.name_fa : a.name_en).localeCompare(isFa ? b.name_fa : b.name_en, isFa ? "fa" : "en")),
    [allTags, isFa],
  );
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

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.title_fa : ui.title_en }]} />

      {/* ---------------- page header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold sm:text-5xl">
            {t(ui, "title")}
            {activeVertical ? (
              <span className="text-ink-soft">
                {" "}
                / {isFa ? activeVertical.name_fa : activeVertical.name_en}
              </span>
            ) : null}
          </h1>
          <p className="mt-4 max-w-[65ch] text-start leading-7 text-ink-soft">{t(ui, "sub")}</p>
        </div>
      </section>

      <CatalogStatusStrip kind="articles" count={all.length} lastUpdated={lastUpdated} />

      <PlaylistShelf kind="article" />

      {/* Search the full article text; facets remain URL-shareable. */}
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-5 px-4 py-5 sm:px-6 2xl:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-20 lg:row-start-1">
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            aria-controls="article-filter-panel"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            className="flex min-h-12 w-full items-center justify-between border-2 border-ink bg-surface px-4 text-start font-mono text-xs font-bold text-ink shadow-hard-sm hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:hidden"
          >
            <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" aria-hidden />{isFa ? "فیلتر مقاله‌ها" : "Article filters"}</span>
            <span className="font-mono text-[10px] text-ink-soft">{activeFilterCount ? `${activeFilterCount} ${isFa ? "فعال" : "active"}` : (isFa ? "همه" : "All")}</span>
          </button>
          <div id="article-filter-panel" className={`${mobileFiltersOpen ? "block" : "hidden"} mt-3 lg:mt-0 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-1`}>
        <div className="space-y-3 border-2 border-ink bg-surface-dim p-3 shadow-hard-sm sm:p-4">
          <div className="flex flex-col gap-2">
            <form key={queryParam} onSubmit={submitQuery} role="search" className="flex min-w-0 flex-1 gap-2">
              <label htmlFor="article-query" className="sr-only">{isFa ? "جست‌وجو در عنوان، متن، نویسنده و موضوع مقاله‌ها" : "Search article titles, body, authors, and topics"}</label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                <input id="article-query" name="q" type="search" defaultValue={queryParam} placeholder={isFa ? "عنوان، متن مقاله، نویسنده یا موضوع را جست‌وجو کن" : "Search article text, author, or topic"} className="h-12 w-full border-2 border-ink bg-surface ps-10 pe-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft" />
              </div>
              <button type="submit" className="inline-flex min-h-12 shrink-0 items-center gap-2 border-2 border-ink bg-mustard px-3 font-mono text-[10px] font-bold uppercase text-ink-on-accent shadow-hard-sm hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Search className="size-4" aria-hidden />{isFa ? "جست‌وجو" : "Search"}
              </button>
            </form>

            <div className="grid gap-2">
              <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                <span className="inline-flex items-center gap-1.5"><FileText className="size-4 shrink-0" aria-hidden />{isFa ? "نوع مقاله" : "Article type"}</span>
                <Select dir={isFa ? "rtl" : "ltr"} value={articleType || "all"} onValueChange={(value) => setParam("type", value === "all" ? "" : value)}>
                  <SelectTrigger id="article-type" dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "نوع مقاله" : "Article type"} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface-dim"><SelectValue /></SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-[10px]">
                    <SelectItem value="all">{isFa ? "همهٔ انواع" : "All types"}</SelectItem>
                    {articleTypeTags.map((tag) => <SelectItem key={tag.slug} value={tag.slug}>{isFa ? tag.name_fa : tag.name_en} · {(articleTypeCounts.get(tag.slug) ?? 0).toLocaleString(isFa ? "fa-IR" : "en-US")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                <span className="inline-flex items-center gap-1.5"><BookOpenText className="size-4 shrink-0" aria-hidden />{isFa ? "زمان مطالعه" : "Reading time"}</span>
                <Select dir={isFa ? "rtl" : "ltr"} value={readTime || "all"} onValueChange={(value) => setParam("reading", value === "all" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "زمان مطالعه" : "Reading time"} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface-dim"><SelectValue /></SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-[10px]">
                    <SelectItem value="all">{isFa ? "همه" : "Any"}</SelectItem>
                    <SelectItem value="short">{isFa ? "تا ۵ دقیقه" : "Up to 5m"}</SelectItem>
                    <SelectItem value="medium">{isFa ? "۶ تا ۱۰ دقیقه" : "6–10m"}</SelectItem>
                    <SelectItem value="long">{isFa ? "بیش از ۱۰ دقیقه" : "Over 10m"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 shrink-0" aria-hidden />{isFa ? "ترتیب" : "Sort"}</span>
                <Select dir={isFa ? "rtl" : "ltr"} value={sort} onValueChange={(value) => setParam("sort", value === "newest" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "ترتیب نمایش مقاله‌ها" : "Article order"} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface-dim"><SelectValue /></SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-[10px]">
                    <SelectItem value="newest">{isFa ? "تازه‌تر" : "Newest"}</SelectItem>
                    <SelectItem value="oldest">{isFa ? "قدیمی‌تر" : "Oldest"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">{t(UI.recipes as Record<string, string>, "filter_world")}:</span>
            <div className="grid w-full gap-1.5" role="radiogroup" aria-label={t(UI.recipes as Record<string, string>, "filter_world")}>
              <FacetOption type="radio" name="article-vertical" checked={!verticalParam} onChange={() => pickWorld("")} label={t(UI.recipes as Record<string, string>, "filter_all")} />
              {populated.map((vertical) => <FacetOption key={vertical.id} type="radio" name="article-vertical" checked={verticalParam === vertical.id} onChange={() => pickWorld(vertical.id)} label={isFa ? vertical.name_fa : vertical.name_en} count={counts.get(vertical.id) ?? 0} />)}
            </div>
          </div>

          <div className="grid gap-2 border-t border-line pt-2">
            <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
              <span>{isFa ? "نویسنده" : "Author"}</span>
              <Select dir={isFa ? "rtl" : "ltr"} value={authorSlug || "all"} onValueChange={(value) => setParam("author", value === "all" ? "" : value)}>
                <SelectTrigger id="article-author" dir={isFa ? "rtl" : "ltr"} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface"><SelectValue /></SelectTrigger>
                <SelectContent className="border-2 border-ink">
                  <SelectItem value="all">{isFa ? "همهٔ نویسنده‌ها" : "All authors"}</SelectItem>
                  {authors.map((author) => <SelectItem key={author.slug} value={author.slug}>{author.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            {hasFilters && <button type="button" onClick={clearFilters} className="ms-auto inline-flex min-h-10 items-center gap-1.5 border-2 border-ink bg-surface px-3 font-mono text-[9px] font-bold uppercase text-ink hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><X className="size-3.5" aria-hidden />{isFa ? "پاک‌کردن فیلترها" : "Clear filters"}</button>}
          </div>

          <details className="border-t-2 border-line pt-2">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <SlidersHorizontal className="size-4 text-brand-deep" aria-hidden />{isFa ? "فیلتر موضوع‌ها" : "Filter by topics"}<span className="text-ink-soft">{selectedTagSlugs.length}</span>
            </summary>
            <div className="space-y-3 border-t border-line py-3">
              <label htmlFor="article-topic" className="flex items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft"><Hash className="size-4 text-brand-deep" aria-hidden />{isFa ? "موضوع؛ نتایج باید همهٔ انتخاب‌ها را داشته باشند" : "Topics; results must include all selections"}</label>
              <input id="article-topic" type="search" value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} placeholder={isFa ? "موضوعی مثل نان، سلامت…" : "Search topics like bread or health…"} className="h-11 w-full max-w-xl border-2 border-ink bg-surface px-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft" />
              {topicQuery.trim() && <div className="grid gap-1.5" role="group" aria-label={isFa ? "نتایج موضوع‌ها" : "Topic matches"}>
                {topicOptions.map(({ slug, count, tag }) => <FacetOption key={slug} checked={selectedTagSlugs.includes(slug)} onChange={() => toggleTag(slug)} label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug} count={count} />)}
                {topicOptions.length === 0 && <span className="text-xs text-ink-soft">{isFa ? "موضوعی با این نام پیدا نشد." : "No matching topics."}</span>}
              </div>}
              {selectedTagSlugs.length > 0 && <div className="flex flex-wrap gap-1.5">{selectedTagSlugs.map((slug) => {
                const tag = tagsBySlug.get(slug);
                return <button key={slug} type="button" onClick={() => toggleTag(slug)} className="inline-flex min-h-9 items-center gap-1 border-2 border-brand-deep bg-brand/10 px-2 font-mono text-[9px] font-bold text-ink hover:bg-brand/20" aria-label={`${isFa ? "حذف موضوع انتخاب‌شده" : "Remove selected topic"}: ${isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}`}>
                  {isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}<X className="size-3" aria-hidden />
                </button>;
              })}</div>}
            </div>
          </details>
        </div>
          </div>
        </aside>

      {/* ---------------- results ---------------- */}
      <section id="catalog-results" className="order-2 min-w-0 scroll-mt-24 bg-cream lg:order-1 lg:col-start-1 lg:row-start-1">
        <div className="w-full py-3 md:py-5">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status" aria-live="polite" aria-atomic="true" className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
            <span dir="ltr" className="text-brand-deep">
              {filtered.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
            </span>{" "}
            {t(ui, "results")}
          </p>
          {hasFilters && <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center gap-1 border-b-2 border-ink px-1 font-mono text-[9px] font-bold uppercase tracking-wider text-brand-deep hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"><X className="size-3.5" aria-hidden />{isFa ? "پاک‌کردن همه" : "Clear all"}</button>}
          </div>

          <CatalogPagination pagination={pagination} />
          {filtered.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
              {pagination.items.map((article) => (
                <ArticleCard key={article.slug} article={article} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {t(ui, "empty")}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_NOTE</p>
            </div>
          )}
          <CatalogPagination pagination={pagination} showPageSize={false} />
        </div>
      </section>
      </div>
    </div>
  );
}
