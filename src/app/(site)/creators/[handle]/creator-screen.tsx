"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useLanguage } from "@/context/language-context";
import { type RecipeFamily, useContent } from "@/data/client";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import { sortRecipes, type RecipeSort } from "@/lib/recipes-sort";
import {
  creatorFilterVerticals,
  filterCreatorRecipes,
  pageSlice,
} from "@/lib/creator-recipes";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/ui/field-select";
import { CreatorHero } from "./components/creator-hero";
import { CreatorStats } from "./components/creator-stats";
import { CreatorRecipes } from "./components/creator-recipes";
import { BottomCta } from "./components/bottom-cta";
import type { ReferralTier } from "@/lib/referral/referral-tiers";
import type { CreatorPublic } from "./creator-types";
import { setLiveTabTitle } from "@/components/system/tab-title";

const PAGE_SIZE = 12;
type ScreenSort = "newest" | "az" | Extract<RecipeSort, "calories" | "calories-desc">;

/**
 * CREATOR SCREEN (I3) — the interactive half of the public creator page.
 * Owns the vertical filter, the sort and the "load more" paging; the server
 * hands it only the creator's PUBLISHED recipes + the SSR calorie index.
 */
export function CreatorScreen({
  creator,
  recipes,
  nutritionIndex,
  tier,
}: {
  creator: CreatorPublic;
  recipes: RecipeFamily[];
  nutritionIndex: Record<string, RecipeFamilyCalorieSummary>;
  /** I7 — referral tier badge (optional) */
  tier?: ReferralTier;
}) {
  const { getVertical } = useContent();
  const { isFa } = useLanguage();
  const browserTitle = creator.name ?? `@${creator.instagramHandle}`;
  useEffect(() => {
    setLiveTabTitle({ fa: browserTitle, en: browserTitle });
    return () => setLiveTabTitle(null);
  }, [browserTitle]);
  const [vertical, setVertical] = useState<string>("all");
  const [sort, setSort] = useState<ScreenSort>("newest");
  const [page, setPage] = useState(1);

  /** only the verticals this creator actually has recipes in */
  const verticalOptions = useMemo(() => creatorFilterVerticals(recipes), [recipes]);

  const kcalOf = useCallback(
    (slug: string): number | null => {
      const s = nutritionIndex[slug];
      return s ? (sort === "calories-desc" ? s.maxPerServingKcal : s.minPerServingKcal) : null;
    },
    [nutritionIndex, sort],
  );

  const filtered = useMemo(
    () => filterCreatorRecipes(recipes, vertical),
    [recipes, vertical],
  );

  const sorted = useMemo(() => {
    if (sort === "newest") return filtered; // server order is updatedAt DESC
    if (sort === "az") {
      return [...filtered].sort((a, b) => {
        const ta = isFa ? a.title_fa : a.title_en;
        const tb = isFa ? b.title_fa : b.title_en;
        return ta.localeCompare(tb, isFa ? "fa" : "en");
      });
    }
    return sortRecipes(filtered, sort, { isFa, kcalOf });
  }, [filtered, sort, isFa, kcalOf]);

  const visible = pageSlice(sorted, page, PAGE_SIZE);
  const hasMore = visible.length < sorted.length;

  function pickVertical(v: string) {
    setVertical(v);
    setPage(1);
  }
  function pickSort(v: ScreenSort) {
    setSort(v);
    setPage(1);
  }

  const ui = { filter: isFa ? "دنیا" : "World", sort: isFa ? "ترتیب" : "Sort" };

  return (
    <>
      <CreatorHero creator={creator} recipeCount={recipes.length} tier={tier} />
      <CreatorStats creator={creator} recipeCount={recipes.length} />

      <section id="recipes" className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 py-10 sm:px-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 dir={isFa ? "rtl" : "ltr"} className="font-display text-2xl font-bold">
              {isFa ? `دستورهای ${creator.name ?? `@${creator.instagramHandle}`}` : `Recipes by ${creator.name ?? `@${creator.instagramHandle}`}`}
            </h2>
            <p dir={isFa ? "rtl" : "ltr"} className="font-mono text-[10px] tracking-widest text-ink-soft">
              {String(filtered.length).padStart(2, "0")} {isFa ? "دستور منتشرشده" : "published"}
            </p>
          </div>

          {/* sort */}
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            <span>{ui.sort}</span>
            <FieldSelect
              dir={isFa ? "rtl" : "ltr"}
              value={sort}
              onValueChange={(next) => pickSort(next as ScreenSort)}
              ariaLabel={ui.sort}
              className="h-11 min-w-[9.5rem] bg-cream px-2.5 text-[11px] uppercase sm:h-10"
              options={[
                { value: "newest", label: isFa ? "جدیدترین" : "Newest" },
                { value: "az", label: isFa ? "الفبایی" : "A–Z" },
                { value: "calories", label: isFa ? "کم‌کالری‌ترین" : "Lowest calories" },
                { value: "calories-desc", label: isFa ? "پُرکالری‌ترین" : "Highest calories" },
              ]}
            />
          </div>
        </div>

        {/* filter chips — only worlds with recipes */}
        {verticalOptions.length > 1 && (
          <div className="mb-5 flex flex-wrap items-center gap-1.5" role="group" aria-label={ui.filter}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={vertical === "all"}
              onClick={() => pickVertical("all")}
              className={
                vertical === "all"
                  ? "min-h-11 sm:min-h-10 bg-[var(--vertical-primary)] px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--vertical-text)] hover:bg-[var(--vertical-primary)]"
                  : "min-h-11 sm:min-h-10 bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-[var(--vertical-muted)]"
              }
            >
              {isFa ? "همه" : "All"}
            </Button>
            {verticalOptions.map((vid) => {
              const v = getVertical(vid);
              return (
                <Button
                  key={vid}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={vertical === vid}
                  onClick={() => pickVertical(vid)}
                  className={
                    vertical === vid
                      ? "min-h-11 sm:min-h-10 bg-[var(--vertical-primary)] px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--vertical-text)] hover:bg-[var(--vertical-primary)]"
                      : "min-h-11 sm:min-h-10 bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-[var(--vertical-muted)]"
                  }
                >
                  {v ? (isFa ? v.name_fa : v.name_en) : vid}
                </Button>
              );
            })}
          </div>
        )}

        <CreatorRecipes recipes={visible} nutritionIndex={nutritionIndex} />

        {hasMore && (
          <div className="mt-6 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => setPage((p) => p + 1)}
              className="min-h-[48px] px-6 font-mono text-xs font-bold uppercase tracking-widest hover:bg-surface-dim"
            >
              {isFa ? "موارد بیشتر" : "Load more"}
            </Button>
          </div>
        )}
      </section>

      <BottomCta creator={creator} />
    </>
  );
}
