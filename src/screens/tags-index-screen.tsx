"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { normalizeFa, UI, useContent } from "@/data/client";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { TagChip } from "@/components/retro/tag-chip";
import { Surface } from "@/components/ui/surface";

export function TagsIndexScreen() {
  const { getTags, getRecipes, getArticles, getProducts } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.tags as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const queryParam = searchParams.get("q") ?? "";
  const [draftState, setDraftState] = useState({ source: queryParam, value: queryParam });
  const draft = draftState.source === queryParam ? draftState.value : queryParam;
  const tags = useMemo(() => getTags(), [getTags]);

  // Count each public item once per tag. This keeps the registry summary
  // linear in the content's tag assignments rather than rescanning all
  // catalogs separately for each of the 100+ tags.
  const usageCounts = useMemo(() => {
    const counts = new Map<string, number>(tags.map((tag) => [tag.slug, 0]));
    const add = (items: Array<{ tags: string[] }>) => {
      for (const item of items) {
        for (const slug of new Set(item.tags)) {
          if (counts.has(slug)) counts.set(slug, (counts.get(slug) ?? 0) + 1);
        }
      }
    };
    add(getRecipes());
    add(getArticles());
    add(getProducts());
    return counts;
  }, [tags, getRecipes, getArticles, getProducts]);

  const filtered = useMemo(() => {
    const query = normalizeFa(queryParam.trim());
    if (!query) return tags;
    return tags.filter((tag) =>
      [tag.slug, tag.name_fa, tag.name_en].some((value) => normalizeFa(value).includes(query)),
    );
  }, [queryParam, tags]);
  const pagination = useCatalogPagination(filtered);

  function applyQuery(value: string) {
    const next = new URLSearchParams(searchKey);
    const normalized = value.trim();
    if (normalized) next.set("q", normalized);
    else next.delete("q");
    next.delete("page");
    const query = next.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}#catalog-results`);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyQuery(draft);
  }

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: t(header, "tags") }]} />

      <header className="border-b-2 border-ink bg-cream px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p dir="ltr" className="font-pixel text-[9px] tracking-widest text-ink-soft">{ui.kicker}</p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t(header, "tags")}</h1>
          <p className="mt-3 max-w-[52ch] font-mono text-xs leading-6 text-ink-soft">
            {isFa ? "هر برچسب یک پرونده است — یکی را باز کن." : "EVERY TAG IS A FILE — OPEN ONE."}
          </p>
          <p className="mt-4 inline-block border border-ink bg-surface px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            {tags.length.toLocaleString(isFa ? "fa-IR" : "en-US")} {isFa ? "برچسب ثبت‌شده" : "TAGS ON FILE"}
          </p>
        </div>
      </header>

      <section id="catalog-results" aria-label={t(header, "tags")} className="mx-auto w-full max-w-6xl flex-1 scroll-mt-24 px-4 py-6 sm:px-6 md:py-8">
        <form role="search" onSubmit={submitSearch} className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <label htmlFor="tag-registry-search" className="sr-only">{t(ui, "search_label")}</label>
          <input
            id="tag-registry-search"
            type="search"
            value={draft}
            onChange={(event) => setDraftState({ source: queryParam, value: event.target.value })}
            placeholder={t(ui, "search_placeholder")}
            autoComplete="off"
            className="h-12 min-w-0 flex-1 border-2 border-ink bg-surface px-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          />
          <div className="flex gap-2">
            <RetroButton type="submit" tone="primary" className="min-h-12 flex-1 gap-2 px-4 sm:flex-none">
              <Search className="size-4" aria-hidden />{t(ui, "search_label")}
            </RetroButton>
            {queryParam && (
              <RetroButton type="button" tone="secondary" aria-label={t(ui, "clear_search")} onClick={() => { setDraftState({ source: queryParam, value: "" }); applyQuery(""); }} className="min-h-12 min-w-12 px-3">
                <X className="size-4" aria-hidden />
              </RetroButton>
            )}
          </div>
        </form>

        {queryParam && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? "جست‌وجوی فعال" : "ACTIVE SEARCH"}</span>
            <button type="button" onClick={() => { setDraftState({ source: queryParam, value: "" }); applyQuery(""); }} className="inline-flex min-h-9 max-w-full items-center gap-2 border-2 border-brand-deep bg-brand/10 px-2 text-xs font-bold text-ink hover:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
              <span className="max-w-[55vw] truncate" dir="auto">{queryParam}</span><X className="size-3.5 shrink-0" aria-hidden />
            </button>
          </div>
        )}

        {filtered.length > 0 ? (
          <>
            <CatalogPagination pagination={pagination} />
            <ul className="flex min-h-40 flex-wrap content-start items-start gap-x-3 gap-y-4 py-3">
              {pagination.items.map((tag) => (
                <li key={tag.slug} className="flex min-w-0 items-center gap-1.5">
                  <TagChip slug={tag.slug} className="!text-xs" />
                  <span dir="ltr" className="shrink-0 border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold leading-5 text-ink-soft">
                    ×{String(usageCounts.get(tag.slug) ?? 0).padStart(2, "0")}
                  </span>
                </li>
              ))}
            </ul>
            <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
          </>
        ) : (
          <Surface variant="dashed" className="mt-6 flex min-h-64 flex-col items-center justify-center p-6 text-center sm:p-10">
            <PixelCrumb size={88} />
            <h2 className="mt-4 max-w-[42ch] font-display text-xl font-bold leading-relaxed">
              {tags.length === 0 && !queryParam ? t(ui, "empty") : t(ui, "empty_search")}
            </h2>
            {queryParam ? (
              <RetroButton tone="primary" onClick={() => { setDraftState({ source: queryParam, value: "" }); applyQuery(""); }} className="mt-5 gap-2">
                <X className="size-4" aria-hidden />{t(ui, "clear_search")}
              </RetroButton>
            ) : (
              <RetroButton asChild tone="secondary" className="mt-5">
                <Link href="/search">{isFa ? "رفتن به جست‌وجوی بایت" : "Search BYTE"}</Link>
              </RetroButton>
            )}
          </Surface>
        )}
      </section>
    </div>
  );
}
