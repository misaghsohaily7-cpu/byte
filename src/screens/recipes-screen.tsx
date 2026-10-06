"use client";

/**
 * /recipes — the RECIPE FAMILIES directory.
 * Filters read + write the URL (?vertical= ?category= ?difficulty= ?sort=)
 * so home-page world cards deep-link correctly and filters are shareable.
 */

import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getRecipes, getVerticals, type Difficulty } from "@/data/client";
import { getVerticalColor, dataVertical } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeCard } from "@/components/retro/recipe-card";
import { FilterChip } from "@/components/retro/filter-chip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RecipeCalorieSummary } from "@/lib/recipe-nutrition";
import { RECIPE_SORTS, isRecipeSort, sortRecipes, type RecipeSort } from "@/lib/recipes-sort";

const SORTS = RECIPE_SORTS;
type Sort = RecipeSort;
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "advanced"];

export function RecipesScreen({
  nutritionIndex,
  verticalToken = "mustard",
}: {
  /** UI5 — SSR calorie badges keyed by slug (absent → no badge) */
  nutritionIndex?: Record<string, RecipeCalorieSummary>;
  /** D5 — the server-resolved world token (SSR `[data-vertical]`) */
  verticalToken?: string;
} = {}) {
  const { t, isFa } = useLanguage();
  const ui = UI.recipes as Record<string, string>;
  const home = UI.home as Record<string, string>;
  const difficulty = UI.difficulty as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const verticalParam = searchParams.get("vertical") ?? "";
  const categoryParam = searchParams.get("category") ?? "";
  const difficultyParam = searchParams.get("difficulty") ?? "";
  const rawSort = searchParams.get("sort") ?? "";
  const sort: Sort = isRecipeSort(rawSort) ? rawSort : "az";

  const verticals = getVerticals();
  const activeVertical = verticals.find((v) => v.id === verticalParam);


  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    replaceParams(next);
  }

  /** URLSearchParams → /recipes?… (replace — keeps back button on the pre-filter page) */
  function replaceParams(next: URLSearchParams) {
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  /** world-filtered set defines the category universe */
  const worldFiltered = useMemo(() => getRecipes(verticalParam || undefined), [verticalParam]);
  const categories = useMemo(
    () => [...new Set(worldFiltered.map((r) => r.category))].sort(),
    [worldFiltered],
  );
  // a stale category (vertical changed elsewhere) must not brick the page
  const category = categories.includes(categoryParam) ? categoryParam : "";

  const filtered = worldFiltered
    .filter((r) => !category || r.category === category)
    .filter((r) => !difficultyParam || r.difficulty === difficultyParam);

  const sorted = sortRecipes(filtered, sort, {
    isFa,
    kcalOf: (slug) => {
      const s = nutritionIndex?.[slug];
      return s ? (s.perServingKcal ?? s.kcal) : null;
    },
  });

  const hasFilters = Boolean(verticalParam || category || difficultyParam);

  function clearFilters() {
    replaceParams(new URLSearchParams());
  }

  /** switching world drops a category that no longer exists */
  function pickWorld(id: string) {
    const next = new URLSearchParams();
    if (id) next.set("vertical", id);
    const nextCategories = new Set(getRecipes(id || undefined).map((r) => r.category));
    if (category && nextCategories.has(category)) next.set("category", category);
    if (difficultyParam && DIFFICULTIES.includes(difficultyParam as Difficulty))
      next.set("difficulty", difficultyParam);
    if (sort !== "az") next.set("sort", sort);
    replaceParams(next);
  }

  return (
    <div key={verticalToken} className="flex flex-1 flex-col" {...dataVertical(verticalToken)}>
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
                {/* ONT1 — vertical hero line carries the bilingual subtitle */}
                {(isFa ? activeVertical.subtitle_fa : activeVertical.subtitle_en) ? (
                  <> · {isFa ? activeVertical.subtitle_fa : activeVertical.subtitle_en}</>
                ) : null}
              </span>
            ) : null}
          </h1>
          <p className="mt-4 max-w-[65ch] text-start leading-7 text-ink-soft">{t(ui, "sub")}</p>
        </div>
      </section>

      {/* ---------------- filter console (sticky under header) ---------------- */}
      <div className="sticky top-16 z-40 border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] space-y-3 px-4 py-3 sm:px-6">
          {/* worlds */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(ui, "filter_world")}:
            </span>
            <FilterChip active={!verticalParam} onClick={() => pickWorld("")}>
              {t(ui, "filter_all")}
            </FilterChip>
            {verticals.map((v) => {
              const c = getVerticalColor(v.color);
              return (
                <FilterChip
                  key={v.id}
                  active={verticalParam === v.id}
                  onClick={() => pickWorld(verticalParam === v.id ? "" : v.id)}
                >
                  {isFa ? v.name_fa : v.name_en}
                </FilterChip>
              );
            })}
          </div>

          {/* categories + difficulty + sort */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
                  {t(ui, "filter_category")}:
                </span>
                <FilterChip active={!category} onClick={() => setParam("category", "")}>
                  {t(ui, "filter_all")}
                </FilterChip>
                {categories.map((cat) => (
                  <FilterChip
                    key={cat}
                    active={category === cat}
                    onClick={() => setParam("category", category === cat ? "" : cat)}
                  >
                    {cat}
                  </FilterChip>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
                {t(ui, "filter_difficulty")}:
              </span>
              <FilterChip active={!difficultyParam} onClick={() => setParam("difficulty", "")}>
                {t(ui, "filter_all")}
              </FilterChip>
              {DIFFICULTIES.map((d) => (
                <FilterChip
                  key={d}
                  active={difficultyParam === d}
                  onClick={() => setParam("difficulty", difficultyParam === d ? "" : d)}
                >
                  {t(difficulty, d)}
                </FilterChip>
              ))}
            </div>

            <label className="ms-auto flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(ui, "sort_label")}
              {/* Rail F5 — the design-system Select (Radix) replaces the bare
                  native <select>: same URL-sort contract, styled trigger +
                  retro dropdown, keyboard navigable by default. */}
              <Select
                value={sort || "az"}
                onValueChange={(v) => setParam("sort", v === "az" ? "" : v)}
              >
                <SelectTrigger
                  dir="ltr"
                  aria-label={t(ui, "sort_label")}
                  className="h-12 w-40 border-2 border-ink bg-surface px-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink shadow-hard-sm hover:bg-surface-dim focus-visible:outline-brand"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-2 border-ink font-mono text-[11px] uppercase">
                  <SelectItem value="az">{t(ui, "sort_az")}</SelectItem>
                  <SelectItem value="time">{t(ui, "sort_time")}</SelectItem>
                  <SelectItem value="vars">{t(ui, "sort_vars")}</SelectItem>
                  <SelectItem value="calories">{t(ui, "sort_calories")}</SelectItem>
                  <SelectItem value="calories-desc">{t(ui, "sort_calories_desc")}</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>
        </div>
      </div>

      {/* ---------------- results ---------------- */}
      <section data-reveal className="bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-8 sm:px-6 md:py-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              <span dir="ltr" className="text-brand-deep">
                {String(sorted.length).padStart(2, "0")}
              </span>{" "}
              {t(ui, "results")}
            </p>
            {hasFilters && (
              <RetroButton tone="ghost" onClick={clearFilters} className="h-9 px-3 font-mono text-[11px]">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                {t(ui, "clear")}
              </RetroButton>
            )}
          </div>

          {sorted.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {sorted.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} nutrition={nutritionIndex?.[recipe.slug]} />
              ))}
            </div>
          ) : (
            /* CRUMB ate the results — spec empty state */
            <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {t(ui, "empty")}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_RECIPE</p>
              <RetroButton tone="primary" onClick={clearFilters} className="mt-6 font-mono text-xs">
                <RotateCcw className="h-4 w-4" aria-hidden />
                {t(ui, "clear")}
              </RetroButton>
            </div>
          )}

          {/* cross-link to the LOG */}
          <p className="mt-10 border-t-2 border-line pt-6 text-center font-mono text-[11px] uppercase tracking-widest text-ink-soft">
            {isFa ? "دنبال قصه می‌گردید؟ " : "LOOKING FOR STORIES? "}
            <Link
              href="/log"
              className="font-bold text-brand-deep hover:underline hover:underline-offset-4"
            >
              {isFa ? home.cta_log_fa : home.cta_log_en} →
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
