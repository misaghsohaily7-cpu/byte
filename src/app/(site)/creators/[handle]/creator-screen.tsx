"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo, Package } from "lucide-react";

import { useLanguage } from "@/context/language-context";
import { type RecipeFamily, useContent } from "@/data/client";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { sortRecipes, type RecipeSort } from "@/lib/recipes-sort";
import {
  creatorFilterVerticals,
  filterCreatorRecipes,
  pageSlice,
} from "@/lib/creator-recipes";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/ui/field-select";
import { Surface } from "@/components/ui/surface";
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
  playlists = [],
  followerCount = 0,
}: {
  creator: CreatorPublic;
  recipes: RecipeFamily[];
  nutritionIndex: Record<string, RecipeFamilyCalorieSummary>;
  /** I7 — referral tier badge (optional) */
  tier?: ReferralTier;
  playlists?: PublicPlaylistSummary[];
  /** Phase 4B — on-platform follower count (ISR initial value) */
  followerCount?: number;
}) {
  const { getVertical } = useContent();
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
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
      <CreatorHero
        creator={creator}
        recipeCount={recipes.length}
        tier={tier}
        followerCount={followerCount}
      />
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

      {playlists.length > 0 && (
        <section
          aria-label={isFa ? "مجموعه‌های کیوریت‌شده" : "Curated collections"}
          className="mx-auto w-full max-w-6xl border-t-2 border-border px-4 py-10 sm:px-6 md:py-12"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">
                BYTE · COLLECTIONS
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
                {isFa ? "مجموعه‌های این خالق" : "Curated Collections"}
              </h2>
            </div>
            <Link
              href="/playlists"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-brand-deep hover:underline"
            >
              {isFa ? "همه مجموعه‌ها" : "All collections"}
              <Arrow className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.map((playlist) => {
              const cardTitle = isFa ? playlist.titleFa : playlist.titleEn;
              const cardDesc = isFa ? playlist.descriptionFa : playlist.descriptionEn;
              return (
                <li key={playlist.id}>
                  <Link
                    href={`/playlists/${playlist.slug}`}
                    className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <Surface variant="raised" interactive className="flex h-full min-h-48 flex-col overflow-hidden">
                      {playlist.coverImage && (
                        <img
                          src={playlist.coverImage}
                          alt={(isFa ? playlist.coverAltFa : playlist.coverAltEn) || cardTitle}
                          width={800}
                          height={450}
                          loading="lazy"
                          decoding="async"
                          className="h-36 w-full border-b-2 border-border object-cover"
                        />
                      )}
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep">
                            <ListVideo className="size-3.5" aria-hidden />
                            BYTE · COLLECTION
                          </span>
                          <Arrow className="size-5 text-brand-deep transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" aria-hidden />
                        </div>
                        <h3 className="mt-4 font-display text-xl font-bold leading-snug group-hover:text-brand-deep">
                          {cardTitle}
                        </h3>
                        {cardDesc && (
                          <p className="mt-2 line-clamp-2 flex-1 text-sm leading-6 text-ink-soft">
                            {cardDesc}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t-2 border-line pt-3 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                          {playlist.recipeCount > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <ChefHat className="size-4 text-leaf-deep" aria-hidden />
                              {playlist.recipeCount} {isFa ? "دستور" : "recipes"}
                            </span>
                          )}
                          {playlist.articleCount > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <BookOpenText className="size-4 text-brand-deep" aria-hidden />
                              {playlist.articleCount} {isFa ? "مقاله" : "articles"}
                            </span>
                          )}
                          {playlist.productCount > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <Package className="size-4 text-mustard" aria-hidden />
                              {playlist.productCount} {isFa ? "محصول" : "products"}
                            </span>
                          )}
                        </div>
                      </div>
                    </Surface>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <BottomCta creator={creator} />
    </>
  );
}
