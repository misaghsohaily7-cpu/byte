"use client";

/**
 * /search — GREP.BYTE (R2: real server route — metadata lives in the page).
 * The query IS the URL (?q=) — shareable, consistent with /recipes filters.
 * Grouped results (recipes / variations / notes) are computed on the server
 * so full editorial article bodies do not need to be shipped in the shared UI catalog.
 * Recent searches persisted locally; "/" jumps here from anywhere.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Search, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, type SearchHit } from "@/data/client";
import { SearchSuggestions } from "@/components/search/search-suggestions";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { useRecentSearches } from "@/hooks/use-recent-searches";
import { localizeDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

/** terminal type badge per hit kind (EN in both languages — console style) */
const TYPE_STYLES: Record<SearchHit["type"], { label: string; className: string }> = {
  recipe: { label: "RECIPE", className: "bg-mustard text-ink-on-accent" },
  variation: { label: "VAR", className: "bg-brand-deep text-surface" },
  article: { label: "LOG", className: "bg-leaf-deep text-surface" },
};

function ResultRow({ hit }: { hit: SearchHit }) {
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const badge = TYPE_STYLES[hit.type];
  const href =
    hit.type === "article"
      ? `/log/${hit.slug}`
      : hit.type === "variation"
        ? `/recipes/${hit.recipeSlug}/${hit.slug}`
        : `/recipes/${hit.slug}`;

  return (
    <Link
      href={href}
      className="group flex min-w-0 w-full items-center gap-4 surface-raised p-4 hover-lift"
    >
      <span
        dir="ltr"
        className={cn(
          "hidden shrink-0 border-2 border-ink px-2 py-1 font-mono text-[10px] font-bold tracking-widest sm:inline-block",
          badge.className,
        )}
      >
        {badge.label}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-base font-bold group-hover:text-brand-deep sm:text-lg">
          {isFa ? hit.titleFa : hit.titleEn}
        </span>
        <span className="mt-1 line-clamp-1 block text-xs leading-5 text-ink-soft sm:text-sm">
          {isFa ? hit.excerptFa : hit.excerptEn}
        </span>
      </span>
      <Arrow
        className="h-4 w-4 shrink-0 text-ink-soft transition-colors group-hover:text-brand-deep"
        aria-hidden
      />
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
  const draftQuery = draft.source === urlQuery ? draft.value : urlQuery;
  const { recent, remember, remove } = useRecentSearches();

  const searchPending = draftQuery.trim() !== searchedQuery.trim();
  const grouped = useMemo(
    () => ({
      recipes: hits.filter((h) => h.type === "recipe"),
      variations: hits.filter((h) => h.type === "variation"),
      articles: hits.filter((h) => h.type === "article"),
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

  /* "/" focuses the console when already on the page */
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

  /** Keep the URL shareable, but wait for a short pause before asking the server. */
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
    setQuery(value, 0);
  }

  const hasQuery = draftQuery.trim().length > 0;

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.title_fa : ui.title_en }]} />

      {/* ---------------- page header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold sm:text-5xl">{t(ui, "title")}</h1>
          <p className="mt-4 max-w-[65ch] text-start leading-7 text-ink-soft">{t(ui, "sub")}</p>
        </div>
      </section>

      {/* ---------------- search console ---------------- */}
      <section className="border-b-2 border-ink bg-ink">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          <form onSubmit={onSubmit} role="search" className="mx-auto max-w-3xl">
            <div className="flex items-stretch border-2 border-ink bg-cream shadow-hard">
              <span
                aria-hidden
                className="flex items-center border-e-2 border-ink bg-mustard px-3 text-ink-on-accent"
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
                className="min-w-0 flex-1 bg-cream px-4 py-3.5 font-mono text-base text-ink outline-none placeholder:text-ink-soft/60"
              />
              {hasQuery && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t(ui, "clear")}
                  className="pressable-sm m-1 flex size-11 shrink-0 items-center justify-center border-2 border-ink bg-surface text-brand-deep shadow-hard-xs transition-colors hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>
            <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-widest text-cream/50">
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

          {/* recent searches — only while the console is empty */}
          {!hasQuery && recent.length > 0 && (
            <div className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-2">
              <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-cream/60">
                {t(ui, "recent")}:
              </span>
              {recent.map((term) => (
                <span
                  key={term}
                  className="flex items-center border border-cream/30 bg-transparent font-mono text-[11px] text-cream"
                >
                  <button
                    type="button"
                    onClick={() => setQuery(term)}
                    className="px-2.5 py-1 hover:bg-cream hover:text-ink"
                  >
                    {term}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(term)}
                    aria-label={`${t(ui, "clear")}: ${term}`}
                    className="pressable-sm flex size-11 shrink-0 items-center justify-center border-s border-cream/30 text-cream/75 transition-colors hover:bg-brand-deep hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mustard"
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- results ---------------- */}
      <section aria-live="polite" className="bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-10">
          {!hasQuery ? (
            /* idle state — waiting for input */
            <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {isFa ? ui.no_query_fa : ui.no_query_en}
              </p>
              <p className="mt-2 border-2 border-ink bg-mustard px-2 py-1 font-pixel text-[9px] tracking-widest text-ink-on-accent">
                {ui.no_query_badge}
              </p>
            </div>
          ) : searchPending ? (
            <div role="status" aria-live="polite" className="py-12 text-center font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              SEARCHING…
            </div>
          ) : hits.length === 0 ? (
            /* CRUMB ate the word */
            <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {isFa ? ui.empty_fa : ui.empty_en}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">
                ERR_NO_MATCH
              </p>
            </div>
          ) : (
            <>
              <p className="mb-6 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
                <span dir="ltr" className="text-brand-deep">
                  {localizeDigits(String(hits.length).padStart(2, "0"), isFa ? "fa" : "en")}
                </span>{" "}
                {t(ui, "results")}
              </p>

              <div className="space-y-8">
                {(
                  [
                    ["group_recipes", grouped.recipes],
                    ["group_variations", grouped.variations],
                    ["group_articles", grouped.articles],
                  ] as const
                ).map(([key, list]) =>
                  list.length > 0 ? (
                    <div key={key}>
                      <h2 className="flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-ink-soft">
                        {t(ui, key)}
                        <span aria-hidden className="h-0.5 flex-1 bg-line" />
                        <span dir="ltr" className="text-brand-deep">
                          {localizeDigits(String(list.length).padStart(2, "0"), isFa ? "fa" : "en")}
                        </span>
                      </h2>
                      <div className="mt-4 grid min-w-0 gap-3 lg:grid-cols-2">
                        {list.map((hit) => (
                          <ResultRow key={`${hit.type}-${hit.slug}`} hit={hit} />
                        ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
