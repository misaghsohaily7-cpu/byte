"use client";

/**
 * /log — THE BYTE LOG: editorial notes directory (R2: real server route —
 * metadata lives in the page).
 * LOG.SYS terminal strip · world filter chips (?vertical=) + tag filter
 * chips (?tag=) in the URL — same contract as /recipes · date-desc cards
 * with reading time · CRUMB empty state.
 */

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/language-context";
import { UI, getArticles, getArticleTags, getVerticals } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { ArticleCard } from "@/components/retro/article-card";
import { FilterChip } from "@/components/retro/filter-chip";
import { cn } from "@/lib/utils";

export function LogScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.log as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const verticalParam = searchParams.get("vertical") ?? "";
  const tagParam = searchParams.get("tag") ?? "";

  const verticals = getVerticals();
  const activeVertical = verticals.find((v) => v.id === verticalParam);

  /** articles are date-desc out of the data layer */
  const all = useMemo(() => getArticles(), []);
  const filtered = useMemo(
    () =>
      all.filter(
        (a) =>
          (!verticalParam || a.vertical === verticalParam) &&
          (!tagParam || a.tags.includes(tagParam)),
      ),
    [all, verticalParam, tagParam],
  );

  /** tag universe with counts (over ALL articles, independent of filters) */
  const tags = useMemo(() => getArticleTags(), []);

  /** per-world counts for the chips (over ALL articles, not the filtered set) */
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of all) map.set(a.vertical, (map.get(a.vertical) ?? 0) + 1);
    return map;
  }, [all]);

  /** worlds that actually have notes — worlds without get no chip */
  const populated = verticals.filter((v) => (counts.get(v.id) ?? 0) > 0);
  const lastCommit = all[0]?.publish_date ?? "—";

  /** filter state IS the URL (replace — back button stays on the unfiltered log) */
  function replaceParams(next: URLSearchParams) {
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function pickWorld(id: string) {
    const next = new URLSearchParams();
    if (id) next.set("vertical", id);
    if (tagParam) next.set("tag", tagParam);
    replaceParams(next);
  }

  /** tag chips toggle; the world filter rides along in the URL */
  function pickTag(tag: string) {
    const next = new URLSearchParams();
    if (verticalParam) next.set("vertical", verticalParam);
    if (tag) next.set("tag", tag);
    replaceParams(next);
  }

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

      {/* ---------------- LOG.SYS terminal strip ---------------- */}
      <section aria-hidden className="border-b-2 border-ink bg-ink">
        <div className="mx-auto flex w-full max-w-6xl 2xl:max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest text-cream/70 sm:px-6">
          <span className="text-mustard">{ui.sys_line}</span>
          <span className="text-cream/30">|</span>
          <span dir="ltr">
            {String(all.length).padStart(2, "0")} NOTES · LAST COMMIT {lastCommit}
          </span>
          <span className="ms-auto inline-block h-3 w-2 animate-blink bg-mustard" />
        </div>
      </section>

      {/* ---------------- world + tag filter ---------------- */}
      <div className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] space-y-2.5 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(UI.recipes as Record<string, string>, "filter_world")}:
            </span>
            <FilterChip active={!verticalParam} onClick={() => pickWorld("")}>
              {t(UI.recipes as Record<string, string>, "filter_all")}
            </FilterChip>
            {populated.map((v) => {
              const c = getVerticalColor(v.color);
              const active = verticalParam === v.id;
              return (
                <FilterChip
                  key={v.id}
                  active={active}
                  onClick={() => pickWorld(active ? "" : v.id)}
                >
                  {isFa ? v.name_fa : v.name_en}
                  <span dir="ltr" className="ms-1.5 opacity-60">
                    {String(counts.get(v.id) ?? 0).padStart(2, "0")}
                  </span>
                </FilterChip>
              );
            })}
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
                {t(ui, "filter_tag")}:
              </span>
              {tags.map(({ tag, count }) => (
                <FilterChip
                  key={tag}
                  active={tagParam === tag}
                  onClick={() => pickTag(tagParam === tag ? "" : tag)}
                >
                  <span dir="ltr">#{tag}</span>
                  <span dir="ltr" className="ms-1.5 opacity-60">
                    {String(count).padStart(2, "0")}
                  </span>
                </FilterChip>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ---------------- results ---------------- */}
      <section className="bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-8 sm:px-6 md:py-10">
          <p className="mb-6 font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
            <span dir="ltr" className="text-brand-deep">
              {String(filtered.length).padStart(2, "0")}
            </span>{" "}
            {t(ui, "results")}
          </p>

          {filtered.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {filtered.map((article) => (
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
        </div>
      </section>
    </div>
  );
}
