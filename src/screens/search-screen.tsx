"use client";

/**
 * /search — Unified visual search across recipes, tools, playlists, articles, shop & variations.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BookOpenText,
  Calculator,
  ChefHat,
  ListVideo,
  Package,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent, type SearchHit } from "@/data/client";
import { SearchSuggestions, searchHitHref } from "@/components/search/search-suggestions";
import { PageHero } from "@/components/layout/page-hero";
import {
  CatalogSidebarLayout,
  FilterSidebarGroup,
  FilterSidebarOption,
} from "@/components/layout/catalog-sidebar-layout";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { useRecentSearches } from "@/hooks/use-recent-searches";
import { localizeDigits } from "@/lib/design/numbers";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { resolvePrimaryArticleType } from "@/lib/article-types";
import { ArticleTypeBadge } from "@/components/retro/article-type-badge";
import { ByteCard } from "@/components/retro/byte-card";
import { TagChip } from "@/components/retro/tag-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

const TYPE_META: Record<
  SearchHit["type"],
  { groupKey: string; labelFa: string; labelEn: string; chipClass: string }
> = {
  recipe: { groupKey: "group_recipes", labelFa: "دستور پخت", labelEn: "RECIPE", chipClass: "bg-mustard text-ink-on-accent" },
  tool: { groupKey: "group_tools", labelFa: "ابزار", labelEn: "TOOL", chipClass: "bg-brand text-surface" },
  playlist: { groupKey: "group_playlists", labelFa: "مجموعه", labelEn: "COLLECTION", chipClass: "bg-ink text-cream" },
  article: { groupKey: "group_articles", labelFa: "مقاله", labelEn: "ARTICLE", chipClass: "bg-leaf-deep text-surface" },
  product: { groupKey: "group_products", labelFa: "فروشگاه", labelEn: "SHOP", chipClass: "bg-surface-dim text-ink" },
  variation: { groupKey: "group_variations", labelFa: "نسخه", labelEn: "VARIATION", chipClass: "bg-brand-deep text-surface" },
};

const DISPLAY_ORDER: SearchHit["type"][] = [
  "recipe",
  "tool",
  "playlist",
  "article",
  "product",
  "variation",
];

function EntityGlyph({ type }: { type: SearchHit["type"] }) {
  if (type === "tool") return <Calculator className="size-10" aria-hidden />;
  if (type === "playlist") return <ListVideo className="size-10" aria-hidden />;
  if (type === "article") return <BookOpenText className="size-10" aria-hidden />;
  if (type === "product") return <Package className="size-10" aria-hidden />;
  return <ChefHat className="size-10" aria-hidden />;
}

function SearchResultCard({ hit }: { hit: SearchHit }) {
  const { isFa, lang, t } = useLanguage();
  const { getVerticalDisplayName, getVertical, getRecipeBySlug, getArticleBySlug, getProductBySlug } = useContent();
  const ui = UI.search as Record<string, string>;
  const meta = TYPE_META[hit.type];
  const vertical = hit.vertical ? getVertical(hit.vertical) : undefined;
  const fallbackTags =
    hit.tags !== undefined
      ? hit.tags
      : hit.type === "recipe"
        ? (getRecipeBySlug(hit.slug)?.tags ?? [])
        : hit.type === "variation" && hit.recipeSlug
          ? (getRecipeBySlug(hit.recipeSlug)?.tags ?? [])
          : hit.type === "article"
            ? (getArticleBySlug(hit.slug)?.tags ?? [])
            : hit.type === "product"
              ? (getProductBySlug(hit.slug)?.tags ?? [])
              : [];
  const tags = fallbackTags.slice(0, 3);
  const title = isFa ? hit.titleFa : hit.titleEn || hit.titleFa;
  const excerpt = isFa ? hit.excerptFa : hit.excerptEn || hit.excerptFa;
  const infoMeta = isFa ? hit.metaFa : hit.metaEn || hit.metaFa;
  const verticalName = hit.vertical
    ? getVerticalDisplayName(hit.vertical, lang as "fa" | "en")
    : null;
  const usesFoodFallback =
    hit.type === "recipe" || hit.type === "variation" || hit.type === "article" || hit.type === "playlist";
  const resolvedImage = usesFoodFallback
    ? resolveFoodImage(hit.image, { verticalId: hit.vertical, kind: hit.type, slug: hit.slug })
    : hit.image && !isPlaceholderImage(hit.image)
      ? hit.image
      : null;

  const articleCategory =
    hit.type === "article" ? resolvePrimaryArticleType(hit.tags ?? []) : undefined;
  const badgeVariant =
    hit.type === "recipe"
      ? "mustard"
      : hit.type === "tool" || hit.type === "variation"
        ? "solidBrand"
        : hit.type === "article"
          ? "solidLeaf"
          : hit.type === "playlist"
            ? "default"
            : "outline";

  return (
    <ByteCard
      className="search-card"
      href={searchHitHref(hit)}
      ariaLabel={title}
      verticalColor={vertical?.color ?? hit.vertical ?? "mustard"}
      isFa={isFa}
      photoSrc={resolvedImage}
      photoAlt={title}
      mediaFallback={
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[var(--vertical-muted)] text-[var(--vertical-primary)]">
          <EntityGlyph type={hit.type} />
        </div>
      }
      topStartBadges={
        <>
          {verticalName && (
            <Badge variant="vertical" size="sm" className="font-bold shadow-hard-xs">
              {verticalName}
            </Badge>
          )}
          {articleCategory ? (
            <ArticleTypeBadge meta={articleCategory} isFa={isFa} className="shadow-hard-xs" />
          ) : (
            <Badge
              variant={badgeVariant}
              size="sm"
              className={cn(
                "font-bold shadow-hard-xs",
                badgeVariant === "outline" && "bg-surface/95 text-ink",
              )}
            >
              {isFa ? meta.labelFa : meta.labelEn}
            </Badge>
          )}
        </>
      }
      title={title}
      description={excerpt || undefined}
      footerLeft={infoMeta || (isFa ? meta.labelFa : meta.labelEn)}
      footerCta={t(ui, "open_item")}
      afterBody={
        tags.length > 0 ? (
          <div dir={isFa ? "rtl" : "ltr"} className="mt-2 flex flex-wrap justify-start gap-1.5">
            {tags.map((tag) => (
              <TagChip key={tag} slug={tag} />
            ))}
          </div>
        ) : undefined
      }
    />
  );
}

export function SearchScreen({ hits, searchedQuery }: { hits: SearchHit[]; searchedQuery: string }) {
  const { t, isFa } = useLanguage();
  const ui = UI.search as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimer = useRef<number | null>(null);
  const urlQuery = searchParams.get("q") ?? "";
  const rawType = searchParams.get("type");
  const activeType: SearchHit["type"] | "all" =
    rawType && DISPLAY_ORDER.includes(rawType as SearchHit["type"])
      ? (rawType as SearchHit["type"])
      : "all";
  const [draft, setDraft] = useState(() => ({ source: urlQuery, value: urlQuery }));
  const draftQuery = draft.source === urlQuery ? draft.value : urlQuery;
  const { recent, remember, remove } = useRecentSearches();

  const searchPending = draftQuery.trim() !== searchedQuery.trim();
  const grouped = useMemo(
    () => ({
      recipe: hits.filter((h) => h.type === "recipe"),
      tool: hits.filter((h) => h.type === "tool"),
      playlist: hits.filter((h) => h.type === "playlist"),
      article: hits.filter((h) => h.type === "article"),
      product: hits.filter((h) => h.type === "product"),
      variation: hits.filter((h) => h.type === "variation"),
    }),
    [hits],
  );
  const activeHits = useMemo(
    () => (activeType === "all" ? DISPLAY_ORDER.flatMap((key) => grouped[key]) : grouped[activeType]),
    [activeType, grouped],
  );
  const pagination = useCatalogPagination(activeHits);
  const pagedGrouped = useMemo(
    () => ({
      recipe: pagination.items.filter((h) => h.type === "recipe"),
      tool: pagination.items.filter((h) => h.type === "tool"),
      playlist: pagination.items.filter((h) => h.type === "playlist"),
      article: pagination.items.filter((h) => h.type === "article"),
      product: pagination.items.filter((h) => h.type === "product"),
      variation: pagination.items.filter((h) => h.type === "variation"),
    }),
    [pagination.items],
  );

  useEffect(() => {
    if (debounceTimer.current !== null) {
      window.clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
  }, [urlQuery]);

  useEffect(() => () => {
    if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
  }, []);

  /* "/" focuses the search input when already on the page */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Keep the URL shareable, waiting briefly while typing or zero-delay on Enter. */
  function setQuery(next: string, delay = 320) {
    setDraft({ source: urlQuery, value: next });
    if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      const value = next.trim();
      const params = new URLSearchParams();
      if (value) params.set("q", value);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, delay);
  }

  function setTypeFilter(next: SearchHit["type"] | "all") {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "all") params.delete("type");
    else params.set("type", next);
    params.delete("page");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}#catalog-results` : `${pathname}#catalog-results`, {
      scroll: false,
    });
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = inputRef.current?.value.trim() ?? "";
    remember(value);
    setQuery(value, 0);
  }

  const hasQuery = draftQuery.trim().length > 0;

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        className="[&>div]:2xl:max-w-[1280px]"
        title={t(ui, "title")}
        description={t(ui, "sub")}
      />

      {/* ---------------- search console ---------------- */}
      <section className="border-b-2 border-border bg-ink">
        <div className="mx-auto w-full max-w-[var(--shell-page)] px-4 py-5 sm:px-6 sm:py-8">
          <form onSubmit={onSubmit} role="search" className="mx-auto max-w-3xl">
            <div className="flex items-stretch overflow-hidden rounded-base border-2 border-border bg-cream shadow-shadow">
              <span
                aria-hidden
                className="hidden items-center border-e-2 border-border bg-mustard px-3.5 text-ink-on-accent sm:flex"
              >
                <Search className="h-4 w-4" />
              </span>
              <input
                ref={inputRef}
                type="search"
                defaultValue={draftQuery}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFa ? ui.placeholder_fa : ui.placeholder_en}
                aria-label={t(ui, "input_aria")}
                autoComplete="off"
                spellCheck={false}
                autoFocus
                className="min-w-0 flex-1 bg-cream px-3 py-3 font-body text-sm text-ink outline-none placeholder:text-ink-soft/60 sm:px-4 sm:py-3.5 sm:text-base"
              />
              {hasQuery && (
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => setQuery("", 0)}
                  aria-label={t(ui, "clear")}
                  className="m-1 size-10 min-h-10 shrink-0 bg-surface text-brand-deep hover:bg-mustard hover:text-ink-on-accent sm:size-11 sm:min-h-11"
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              )}
              <Button
                type="submit"
                variant="mustard"
                className="m-1 min-h-10 shrink-0 px-3 font-body text-xs font-bold sm:min-h-11 sm:px-4"
              >
                {t(ui, "search_btn")}
              </Button>
            </div>
            <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-widest text-cream/55">
              {t(ui, "hint")}
            </p>
          </form>

          {searchPending && (
            <SearchSuggestions
              query={draftQuery}
              isFa={isFa}
              onSelect={() => remember(draftQuery.trim())}
              className="mx-auto max-w-3xl"
            />
          )}

          {/* recent searches — only while empty */}
          {!hasQuery && recent.length > 0 && (
            <div className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-2">
              <span className="me-1 font-body text-xs font-bold text-cream/70">
                {t(ui, "recent")}:
              </span>
              {recent.map((term) => (
                <span
                  key={term}
                  className="flex items-center rounded-sm border border-cream/30 bg-transparent text-xs text-cream"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setQuery(term, 0)}
                    className="h-10 rounded-none border-0 px-2.5 text-xs text-cream shadow-none hover:bg-cream hover:text-ink"
                  >
                    {term}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(term)}
                    aria-label={`${t(ui, "clear")}: ${term}`}
                    className="size-10 shrink-0 rounded-none border-0 border-s border-cream/30 text-cream/75 shadow-none hover:bg-brand-deep hover:text-cream focus-visible:ring-mustard"
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </Button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- results ---------------- */}
      <section id="catalog-results" aria-live="polite" className="scroll-mt-28 flex-1 bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-10 2xl:max-w-[1280px]">
          {!hasQuery ? (
            <Surface variant="dashed" className="flex flex-col items-center px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {isFa ? ui.no_query_fa : ui.no_query_en}
              </p>
              <Badge variant="mustard" className="mt-2 font-pixel text-[9px] tracking-widest">
                {ui.no_query_badge}
              </Badge>
            </Surface>
          ) : searchPending ? (
            <div role="status" aria-live="polite" className="py-12 text-center font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              {isFa ? "در حال جستجو…" : "SEARCHING…"}
            </div>
          ) : hits.length === 0 ? (
            <Surface variant="dashed" className="flex flex-col items-center px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {isFa ? ui.empty_fa : ui.empty_en}
              </p>
            </Surface>
          ) : (
            <CatalogSidebarLayout
              sidebarTitle={isFa ? "فیلتر نتایج" : "Filter results"}
              sidebarLabel={isFa ? "فیلتر نوع نتایج" : "Filter results by type"}
              activeFilterCount={activeType !== "all" ? 1 : 0}
              onClearAll={() => setTypeFilter("all")}
              clearLabel={t(ui, "tab_all")}
              isFa={isFa}
              resultsSummary={
                <p className="flex items-center gap-1.5 font-body text-xs font-bold text-ink-soft">
                  <span dir="ltr" className="text-brand-deep">
                    {localizeDigits(String(activeHits.length), isFa ? "fa" : "en")}
                  </span>
                  <span>{t(ui, "results")}</span>
                </p>
              }
              sidebar={
                <FilterSidebarGroup title={isFa ? "نوع محتوا" : "Content type"}>
                  <div
                    role="group"
                    aria-label={isFa ? "فیلتر بر اساس نوع محتوا" : "Filter by content type"}
                    className="space-y-1.5"
                  >
                    <FilterSidebarOption
                      active={activeType === "all"}
                      ariaPressed={activeType === "all"}
                      onClick={() => setTypeFilter("all")}
                      label={t(ui, "tab_all")}
                      count={localizeDigits(String(hits.length), isFa ? "fa" : "en")}
                    />
                    {DISPLAY_ORDER.map((typeKey) => {
                      const count = grouped[typeKey].length;
                      if (count === 0) return null;
                      const meta = TYPE_META[typeKey];
                      const active = activeType === typeKey;
                      return (
                        <FilterSidebarOption
                          key={typeKey}
                          active={active}
                          ariaPressed={active}
                          onClick={() => setTypeFilter(active ? "all" : typeKey)}
                          label={t(ui, meta.groupKey)}
                          count={localizeDigits(String(count), isFa ? "fa" : "en")}
                        />
                      );
                    })}
                  </div>
                </FilterSidebarGroup>
              }
            >
              <div className="hidden flex-wrap items-center justify-between gap-4 border-b-2 border-line pb-3 lg:flex">
                <p className="flex items-center gap-2 font-body text-sm font-bold text-ink">
                  <Sparkles className="size-4 text-brand-deep" aria-hidden />
                  <span dir="ltr" className="text-brand-deep">
                    {localizeDigits(String(activeHits.length), isFa ? "fa" : "en")}
                  </span>
                  <span>{t(ui, "results")}</span>
                </p>
              </div>

              <CatalogPagination pagination={pagination} sticky={false} />

              {activeType === "all" ? (
                <div className="space-y-10">
                  {DISPLAY_ORDER.map((typeKey) => {
                    const list = pagedGrouped[typeKey];
                    if (list.length === 0) return null;
                    const meta = TYPE_META[typeKey];
                    const totalForType = grouped[typeKey].length;
                    return (
                      <div key={typeKey}>
                        <h2 className="flex items-center gap-3 font-display text-lg font-bold text-ink sm:text-xl">
                          <span>{t(ui, meta.groupKey)}</span>
                          <span aria-hidden className="h-0.5 flex-1 bg-line" />
                          <span dir="ltr" className="font-mono text-sm font-bold text-brand-deep">
                            {localizeDigits(String(totalForType), isFa ? "fa" : "en")}
                          </span>
                        </h2>
                        <div className="mt-4 grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                          {list.map((hit) => (
                            <SearchResultCard
                              key={`${hit.type}-${hit.recipeSlug ?? ""}-${hit.slug}`}
                              hit={hit}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {pagination.items.map((hit) => (
                    <SearchResultCard
                      key={`${hit.type}-${hit.recipeSlug ?? ""}-${hit.slug}`}
                      hit={hit}
                    />
                  ))}
                </div>
              )}

              {pagination.pageCount > 1 && (
                <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
              )}
            </CatalogSidebarLayout>
          )}
        </div>
      </section>
    </div>
  );
}
