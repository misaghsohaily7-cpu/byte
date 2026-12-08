"use client";

/**
 * /search — Unified visual search across recipes, tools, playlists, articles, shop & variations.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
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
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { useRecentSearches } from "@/hooks/use-recent-searches";
import { localizeDigits } from "@/lib/design/numbers";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

const TYPE_META: Record<
  SearchHit["type"],
  { groupKey: string; labelFa: string; labelEn: string; chipClass: string }
> = {
  recipe: { groupKey: "group_recipes", labelFa: "دستورپخت", labelEn: "RECIPE", chipClass: "bg-mustard text-ink-on-accent" },
  tool: { groupKey: "group_tools", labelFa: "ابزار محاسبه‌گر", labelEn: "TOOL", chipClass: "bg-brand text-surface" },
  playlist: { groupKey: "group_playlists", labelFa: "پلی‌لیست", labelEn: "PLAYLIST", chipClass: "bg-ink text-cream" },
  article: { groupKey: "group_articles", labelFa: "مقاله", labelEn: "NOTE", chipClass: "bg-leaf-deep text-surface" },
  product: { groupKey: "group_products", labelFa: "فروشگاه", labelEn: "SHOP", chipClass: "bg-surface-dim text-ink" },
  variation: { groupKey: "group_variations", labelFa: "روایت", labelEn: "VARIATION", chipClass: "bg-brand-deep text-surface" },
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
  const { getVerticalDisplayName } = useContent();
  const ui = UI.search as Record<string, string>;
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const meta = TYPE_META[hit.type];
  const vColor = getVerticalColor(hit.vertical ?? "mustard");
  const title = isFa ? hit.titleFa : hit.titleEn || hit.titleFa;
  const excerpt = isFa ? hit.excerptFa : hit.excerptEn || hit.excerptFa;
  const infoMeta = isFa ? hit.metaFa : hit.metaEn || hit.metaFa;
  const verticalName = hit.vertical
    ? getVerticalDisplayName(hit.vertical, lang as "fa" | "en")
    : null;

  return (
    <Link
      href={searchHitHref(hit)}
      {...vColor.data}
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-base border-2 border-border bg-surface shadow-hard-sm transition-all hover:-translate-y-0.5 hover:bg-cream"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b-2 border-border bg-surface-dim">
        {hit.image ? (
          <img
            src={hit.image}
            alt={title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-mustard/15 text-[var(--vertical-primary)]">
            <EntityGlyph type={hit.type} />
          </div>
        )}

        <span
          className={cn(
            "absolute start-3 top-3 rounded-sm border-2 border-border px-2 py-0.5 text-[11px] font-bold shadow-hard-sm",
            meta.chipClass,
          )}
        >
          {isFa ? meta.labelFa : meta.labelEn}
        </span>

        {verticalName && (
          <span className="absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface/95 px-2 py-0.5 text-[10px] font-bold text-ink">
            <span className="size-1.5 rounded-full bg-[var(--vertical-primary)]" aria-hidden />
            {verticalName}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-ink transition-colors group-hover:text-brand-deep sm:text-lg">
          {title}
        </h3>
        {excerpt && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-6 text-ink-soft sm:text-sm">
            {excerpt}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
          <span className="truncate font-semibold text-ink-soft">
            {infoMeta || (isFa ? meta.labelFa : meta.labelEn)}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-brand-deep">
            {t(ui, "open_item")}
            <Arrow className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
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
  const [draft, setDraft] = useState(() => ({ source: urlQuery, value: urlQuery }));
  const [activeType, setActiveType] = useState<SearchHit["type"] | "all">("all");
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

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = inputRef.current?.value.trim() ?? "";
    remember(value);
    setActiveType("all");
    setQuery(value, 0);
  }

  const hasQuery = draftQuery.trim().length > 0;
  const visibleTypes = activeType === "all" ? DISPLAY_ORDER : [activeType];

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
        <div className="mx-auto w-full max-w-[var(--shell-page)] px-4 py-8 sm:px-6">
          <form onSubmit={onSubmit} role="search" className="mx-auto max-w-3xl">
            <div className="flex items-stretch overflow-hidden rounded-base border-2 border-border bg-cream shadow-shadow">
              <span
                aria-hidden
                className="flex items-center border-e-2 border-border bg-mustard px-3.5 text-ink-on-accent"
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
                className="min-w-0 flex-1 bg-cream px-4 py-3.5 font-body text-base text-ink outline-none placeholder:text-ink-soft/60"
              />
              {hasQuery && (
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => setQuery("", 0)}
                  aria-label={t(ui, "clear")}
                  className="m-1 size-11 min-h-11 shrink-0 bg-surface text-brand-deep hover:bg-mustard hover:text-ink-on-accent"
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              )}
              <Button
                type="submit"
                variant="mustard"
                className="m-1 min-h-11 shrink-0 px-4 font-body text-xs font-bold"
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
      <section aria-live="polite" className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-[var(--shell-page)] px-4 py-8 sm:px-6 md:py-10">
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
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">
                ERR_NO_MATCH
              </p>
            </Surface>
          ) : (
            <>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-2 border-line pb-4">
                <p className="flex items-center gap-2 font-body text-sm font-bold text-ink">
                  <Sparkles className="size-4 text-brand-deep" aria-hidden />
                  <span dir="ltr" className="text-brand-deep">
                    {localizeDigits(String(hits.length), isFa ? "fa" : "en")}
                  </span>
                  <span>{t(ui, "results")}</span>
                </p>

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveType("all")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-base border-2 px-3 py-1.5 text-xs font-bold transition-colors",
                      activeType === "all"
                        ? "border-border bg-mustard text-ink-on-accent shadow-hard-sm"
                        : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink",
                    )}
                  >
                    <span>{t(ui, "tab_all")}</span>
                    <span dir="ltr">({localizeDigits(String(hits.length), isFa ? "fa" : "en")})</span>
                  </button>
                  {DISPLAY_ORDER.map((typeKey) => {
                    const count = grouped[typeKey].length;
                    if (count === 0) return null;
                    const meta = TYPE_META[typeKey];
                    const active = activeType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => setActiveType(active ? "all" : typeKey)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-base border-2 px-3 py-1.5 text-xs font-bold transition-colors",
                          active
                            ? "border-border bg-mustard text-ink-on-accent shadow-hard-sm"
                            : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink",
                        )}
                      >
                        <span>{t(ui, meta.groupKey)}</span>
                        <span dir="ltr">({localizeDigits(String(count), isFa ? "fa" : "en")})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-10">
                {visibleTypes.map((typeKey) => {
                  const list = grouped[typeKey];
                  if (list.length === 0) return null;
                  const meta = TYPE_META[typeKey];
                  return (
                    <div key={typeKey}>
                      <h2 className="flex items-center gap-3 font-display text-lg font-bold text-ink sm:text-xl">
                        <span>{t(ui, meta.groupKey)}</span>
                        <span aria-hidden className="h-0.5 flex-1 bg-line" />
                        <span dir="ltr" className="font-mono text-sm font-bold text-brand-deep">
                          {localizeDigits(String(list.length), isFa ? "fa" : "en")}
                        </span>
                      </h2>
                      <div className="mt-4 grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
            </>
          )}
        </div>
      </section>
    </div>
  );
}
