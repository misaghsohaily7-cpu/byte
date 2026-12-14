"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { normalizeFa, UI, useContent } from "@/data/client";
import { TAG_GROUPS } from "@/lib/tag-groups";
import { toPersianDigits } from "@/lib/design/numbers";
import { PageHero } from "@/components/layout/page-hero";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { TagChip } from "@/components/retro/tag-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";

type TagUsage = {
  total: number;
  recipes: number;
  articles: number;
  products: number;
};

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
  const activeGroup = searchParams.get("group") ?? "";
  const [draftState, setDraftState] = useState({ source: queryParam, value: queryParam });
  const draft = draftState.source === queryParam ? draftState.value : queryParam;
  const tags = useMemo(() => getTags(), [getTags]);

  // Count each public item once per tag broken down by content bucket.
  const usageCounts = useMemo(() => {
    const counts = new Map<string, TagUsage>(
      tags.map((tag) => [tag.slug, { total: 0, recipes: 0, articles: 0, products: 0 }]),
    );
    const bump = (items: ReadonlyArray<{ tags: readonly string[] }>, key: keyof Omit<TagUsage, "total">) => {
      for (const item of items) {
        for (const slug of new Set(item.tags)) {
          const entry = counts.get(slug);
          if (entry) {
            entry[key] += 1;
            entry.total += 1;
          }
        }
      }
    };
    bump(getRecipes(), "recipes");
    bump(getArticles(), "articles");
    bump(getProducts().filter((p) => p.published), "products");
    return counts;
  }, [tags, getRecipes, getArticles, getProducts]);

  const availableGroups = useMemo(() => {
    const countByGroup = new Map<string, number>();
    for (const tag of tags) {
      if (tag.group) {
        countByGroup.set(tag.group, (countByGroup.get(tag.group) ?? 0) + 1);
      }
    }
    return TAG_GROUPS.filter((g) => (countByGroup.get(g.value) ?? 0) > 0).map((g) => ({
      ...g,
      count: countByGroup.get(g.value) ?? 0,
    }));
  }, [tags]);

  const groupLabels = useMemo(
    () => new Map<string, string>(TAG_GROUPS.map((g) => [g.value, isFa ? g.nameFa : g.nameEn])),
    [isFa],
  );

  const filtered = useMemo(() => {
    const query = normalizeFa(queryParam.trim());
    return tags
      .filter((tag) => {
        if (activeGroup && tag.group !== activeGroup) return false;
        if (!query) return true;
        return [tag.slug, tag.name_fa, tag.name_en].some((value) => normalizeFa(value).includes(query));
      })
      .sort((a, b) => {
        const diff = (usageCounts.get(b.slug)?.total ?? 0) - (usageCounts.get(a.slug)?.total ?? 0);
        return diff !== 0 ? diff : a.slug.localeCompare(b.slug);
      });
  }, [queryParam, activeGroup, tags, usageCounts]);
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

  function setGroup(group: string) {
    const next = new URLSearchParams(searchKey);
    if (group) next.set("group", group);
    else next.delete("group");
    next.delete("page");
    const query = next.toString();
    router.push(`${pathname}${query ? `?${query}` : ""}#catalog-results`);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyQuery(draft);
  }

  const fmtCount = (n: number) =>
    isFa ? toPersianDigits(String(n)) : String(n);

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: t(header, "tags") }]}
        kicker={ui.kicker}
        title={t(header, "tags")}
        description={isFa ? "مرور همهٔ موضوعات و برچسب‌ها — یکی را انتخاب کنید." : "Browse all topics and tags — choose one."}
      >
        <Badge variant="outline" className="mt-4 text-[10px]">
          {tags.length.toLocaleString(isFa ? "fa-IR" : "en-US")} {isFa ? "برچسب ثبت‌شده" : "TAGS ON FILE"}
        </Badge>
      </PageHero>

      <section id="catalog-results" aria-label={t(header, "tags")} className="mx-auto w-full max-w-6xl flex-1 scroll-mt-24 px-4 py-6 sm:px-6 md:py-8">
        <form role="search" onSubmit={submitSearch} className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <label htmlFor="tag-registry-search" className="sr-only">{t(ui, "search_label")}</label>
          <Input
            id="tag-registry-search"
            type="search"
            value={draft}
            onChange={(event) => setDraftState({ source: queryParam, value: event.target.value })}
            placeholder={t(ui, "search_placeholder")}
            autoComplete="off"
            className="h-12 min-w-0 flex-1 px-3"
          />
          <div className="flex gap-2">
            <Button type="submit" className="min-h-12 flex-1 gap-2 px-4 sm:flex-none">
              <Search className="size-4" aria-hidden />{t(ui, "search_label")}
            </Button>
            {queryParam && (
              <Button type="button" variant="outline" aria-label={t(ui, "clear_search")} onClick={() => { setDraftState({ source: queryParam, value: "" }); applyQuery(""); }} className="min-h-12 min-w-12 px-3">
                <X className="size-4" aria-hidden />
              </Button>
            )}
          </div>
        </form>

        {availableGroups.length > 0 && (
          <div
            role="group"
            aria-label={isFa ? "فیلتر برچسب‌ها بر اساس دسته‌بندی" : "Filter tags by group"}
            className="mt-4 flex flex-wrap items-center gap-1.5"
          >
            <Button
              type="button"
              size="xs"
              variant={activeGroup === "" ? "ink" : "outline"}
              aria-pressed={activeGroup === ""}
              onClick={() => setGroup("")}
              className="font-body text-xs font-bold"
            >
              {isFa ? `همه (${fmtCount(tags.length)})` : `All (${tags.length})`}
            </Button>
            {availableGroups.map((g) => {
              const active = activeGroup === g.value;
              return (
                <Button
                  key={g.value}
                  type="button"
                  size="xs"
                  variant={active ? "ink" : "outline"}
                  aria-pressed={active}
                  onClick={() => setGroup(active ? "" : g.value)}
                  className="font-body text-xs font-bold"
                >
                  {isFa ? g.nameFa : g.nameEn} ({fmtCount(g.count)})
                </Button>
              );
            })}
          </div>
        )}

        {(queryParam || activeGroup) && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? "فیلتر فعال" : "ACTIVE FILTER"}</span>
            {activeGroup && (
              <Button type="button" variant="outline" size="xs" onClick={() => setGroup("")} className="border-brand-deep bg-brand/10 font-body text-xs font-bold hover:bg-brand/20">
                {groupLabels.get(activeGroup) ?? activeGroup}<X className="size-3.5 shrink-0" aria-hidden />
              </Button>
            )}
            {queryParam && (
              <Button type="button" variant="outline" size="xs" onClick={() => { setDraftState({ source: queryParam, value: "" }); applyQuery(""); }} className="max-w-full border-brand-deep bg-brand/10 text-xs font-bold hover:bg-brand/20">
                <span className="max-w-[55vw] truncate" dir="auto">{queryParam}</span><X className="size-3.5 shrink-0" aria-hidden />
              </Button>
            )}
          </div>
        )}

        {filtered.length > 0 ? (
          <>
            <CatalogPagination pagination={pagination} />
            <ul className="grid min-h-40 grid-cols-1 gap-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
              {pagination.items.map((tag) => {
                const usage = usageCounts.get(tag.slug) ?? { total: 0, recipes: 0, articles: 0, products: 0 };
                const grpLabel = tag.group ? groupLabels.get(tag.group) : undefined;
                const breakdown = [
                  usage.recipes > 0 ? `${fmtCount(usage.recipes)} ${isFa ? "دستور" : "recipes"}` : null,
                  usage.articles > 0 ? `${fmtCount(usage.articles)} ${isFa ? "مقاله" : "notes"}` : null,
                  usage.products > 0 ? `${fmtCount(usage.products)} ${isFa ? "محصول" : "shop"}` : null,
                ].filter((part): part is string => Boolean(part));
                return (
                  <li key={tag.slug} className="flex min-w-0 flex-col justify-between gap-2 rounded-base border-2 border-border bg-surface p-3 shadow-hard-xs">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <TagChip slug={tag.slug} className="!text-xs" />
                      <Badge variant="outline" size="xs" dir="ltr" className="shrink-0 font-bold text-ink-soft">
                        ×{String(usage.total).padStart(2, "0")}
                      </Badge>
                    </div>
                    {(grpLabel || breakdown.length > 0) && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-soft">
                        {grpLabel && (
                          <span className="rounded-sm bg-surface-dim px-1.5 py-0.5 font-body font-semibold text-ink">
                            {grpLabel}
                          </span>
                        )}
                        {breakdown.length > 0 && (
                          <span className="font-body">{breakdown.join(" · ")}</span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
          </>
        ) : (
          <Surface variant="dashed" className="mt-6 flex min-h-64 flex-col items-center justify-center p-6 text-center sm:p-10">
            <PixelCrumb size={88} />
            <h2 className="mt-4 max-w-[42ch] font-display text-xl font-bold leading-relaxed">
              {tags.length === 0 && !queryParam ? t(ui, "empty") : t(ui, "empty_search")}
            </h2>
            {queryParam || activeGroup ? (
              <Button type="button" onClick={() => { setDraftState({ source: queryParam, value: "" }); router.replace(`${pathname}#catalog-results`); }} className="mt-5 gap-2">
                <X className="size-4" aria-hidden />{t(ui, "clear_search")}
              </Button>
            ) : (
              <Button asChild variant="outline" className="mt-5">
                <Link href="/search">{isFa ? "رفتن به جست‌وجوی بایت" : "Search BYTE"}</Link>
              </Button>
            )}
          </Surface>
        )}
      </section>
    </div>
  );
}
