"use client";

/**
 * /recipes — the RECIPE FAMILIES directory.
 * Filters read + write the URL (?vertical= ?category= ?difficulty= ?sort=)
 * so home-page world cards deep-link correctly and filters are shareable.
 */

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X, RotateCcw, SlidersHorizontal, ChefHat, Hash } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, normalizeFa, type Difficulty, useContent } from "@/data/client";
import { dataVertical } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeCard } from "@/components/retro/recipe-card";
import { PlaylistShelf } from "@/components/retro/playlist-shelf";
import { FacetOption } from "@/components/retro/facet-option";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import { isRecipeSort, sortRecipes, type RecipeSort } from "@/lib/recipes-sort";
import { matchesRecipeFilters, recipeIngredientIds } from "@/lib/public-content-filters";
import { latestContentUpdate } from "@/lib/catalog-last-updated";

type Sort = RecipeSort;
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "advanced", "professional"];

export function RecipesScreen({
  nutritionIndex,
  verticalToken = "mustard",
  recipeSearchMatches,
}: {
  /** UI5 — SSR calorie badges keyed by slug (absent → no badge) */
  nutritionIndex?: Record<string, RecipeFamilyCalorieSummary>;
  /** D5 — the server-resolved world token (SSR `[data-vertical]`) */
  verticalToken?: string;
  /** Full-text results computed from the server's complete recipe snapshot. */
  recipeSearchMatches?: string[];
} = {}) {
  const { getRecipes, getRecipeTags, getIngredients, getTags, getVerticals } = useContent();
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
  const queryParam = searchParams.get("q") ?? "";
  const searchParamsKey = searchParams.toString();
  const [ingredientQuery, setIngredientQuery] = useState("");
  const [tagQuery, setTagQuery] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const selectedIngredientIds = useMemo(() => [...new Set(new URLSearchParams(searchParamsKey).getAll("ingredient"))], [searchParamsKey]);
  const selectedTagSlugs = useMemo(() => [...new Set(new URLSearchParams(searchParamsKey).getAll("tag"))], [searchParamsKey]);
  const rawTimeFilter = searchParams.get("time") ?? "";
  const timeFilter = ["30", "60", "long"].includes(rawTimeFilter) ? rawTimeFilter : "";
  const maxActiveMinutes = timeFilter === "30" ? 30 : timeFilter === "60" ? 60 : undefined;
  const minActiveMinutes = timeFilter === "long" ? 61 : undefined;
  const rawTotalTimeFilter = searchParams.get("totalTime") ?? "";
  const totalTimeFilter = ["60", "360", "1440", "long"].includes(rawTotalTimeFilter) ? rawTotalTimeFilter : "";
  const maxTotalMinutes = totalTimeFilter === "60" ? 60 : totalTimeFilter === "360" ? 360 : totalTimeFilter === "1440" ? 1440 : undefined;
  const minTotalMinutes = totalTimeFilter === "long" ? 1441 : undefined;

  const verticals = getVerticals();
  const activeVertical = verticals.find((v) => v.id === verticalParam);
  const ingredientsById = useMemo(() => new Map(getIngredients().map((ingredient) => [ingredient.id, ingredient])), [getIngredients]);
  const tags = useMemo(() => getTags(), [getTags]);
  const tagsBySlug = useMemo(() => new Map(tags.map((tag) => [tag.slug, tag])), [tags]);
  const serverSearchMatches = useMemo(() => recipeSearchMatches ? new Set(recipeSearchMatches) : null, [recipeSearchMatches]);
  const recipeTags = useMemo(() => getRecipeTags(), [getRecipeTags]);
  const allRecipes = useMemo(() => getRecipes(), [getRecipes]);
  const lastUpdated = useMemo(() => latestContentUpdate(allRecipes.map((recipe) => recipe.updated_at)), [allRecipes]);
  const ingredientCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const recipe of allRecipes) {
      for (const ingredientId of recipeIngredientIds(recipe)) counts.set(ingredientId, (counts.get(ingredientId) ?? 0) + 1);
    }
    return counts;
  }, [allRecipes]);


  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    replaceParams(next);
  }

  /** URLSearchParams → /recipes?… (replace — keeps back button on the pre-filter page) */
  function replaceParams(next: URLSearchParams) {
    next.delete("page");
    if (searchParams.has("pageSize") && !next.has("pageSize")) next.set("pageSize", searchParams.get("pageSize")!);
    const qs = next.toString();
    router.replace(`${qs ? `${pathname}?${qs}` : pathname}#catalog-results`);
  }

  /** world-filtered set defines the category universe */
  const worldFiltered = useMemo(() => getRecipes(verticalParam || undefined), [verticalParam, getRecipes]);
  const categories = useMemo(
    () => [...new Set(worldFiltered.map((r) => r.category))].sort(),
    [worldFiltered],
  );
  // a stale category (vertical changed elsewhere) must not brick the page
  const category = categories.includes(categoryParam) ? categoryParam : "";

  const filtered = useMemo(() => worldFiltered.filter((recipe) => {
    const matchesFacets = matchesRecipeFilters(recipe, {
    query: serverSearchMatches ? "" : queryParam,
    ingredientIds: selectedIngredientIds,
    tagSlugs: selectedTagSlugs,
    vertical: verticalParam,
    category,
    difficulty: DIFFICULTIES.includes(difficultyParam as Difficulty) ? difficultyParam : "",
    maxActiveMinutes,
    minActiveMinutes,
    maxTotalMinutes,
    minTotalMinutes,
  }, ingredientsById, tagsBySlug);
    const matchesQuery = !queryParam || !serverSearchMatches || serverSearchMatches.has(recipe.slug);
    return matchesFacets && matchesQuery;
  }), [
    worldFiltered,
    queryParam,
    selectedIngredientIds,
    selectedTagSlugs,
    verticalParam,
    category,
    difficultyParam,
    maxActiveMinutes,
    minActiveMinutes,
    maxTotalMinutes,
    minTotalMinutes,
    ingredientsById,
    tagsBySlug,
    serverSearchMatches,
  ]);

  const sorted = useMemo(() => sortRecipes(filtered, sort, {
    isFa,
    kcalOf: (slug) => {
      const s = nutritionIndex?.[slug];
      return s ? (sort === "calories-desc" ? s.maxPerServingKcal : s.minPerServingKcal) : null;
    },
  }), [filtered, sort, isFa, nutritionIndex]);
  const pagination = useCatalogPagination(sorted);

  const hasFilters = Boolean(queryParam || verticalParam || category || difficultyParam || timeFilter || totalTimeFilter || sort !== "az" || selectedIngredientIds.length || selectedTagSlugs.length);
  const activeFilterCount = Number(Boolean(queryParam || verticalParam || category || difficultyParam || timeFilter || totalTimeFilter || sort !== "az")) + selectedIngredientIds.length + selectedTagSlugs.length;

  function clearFilters() {
    setIngredientQuery("");
    setTagQuery("");
    replaceParams(new URLSearchParams());
  }

  /** switching world drops a category that no longer exists */
  function pickWorld(id: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (id) next.set("vertical", id);
    else next.delete("vertical");
    const nextCategories = new Set(getRecipes(id || undefined).map((r) => r.category));
    if (category && !nextCategories.has(category)) next.delete("category");
    replaceParams(next);
  }

  function toggleMultiParam(key: "ingredient" | "tag", value: string) {
    const next = new URLSearchParams(searchParams.toString());
    const values = next.getAll(key);
    next.delete(key);
    const updated = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
    updated.sort((a, b) => a.localeCompare(b));
    updated.forEach((item) => next.append(key, item));
    replaceParams(next);
  }

  function submitQuery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams(searchParams.toString());
    const value = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    if (value) next.set("q", value);
    else next.delete("q");
    replaceParams(next);
  }

  const ingredientOptions = useMemo(() => [...ingredientsById.values()]
    .map((ingredient) => ({ id: ingredient.id, count: ingredientCounts.get(ingredient.id) ?? 0, ingredient }))
    .filter(({ id, ingredient }) => {
      const query = normalizeFa(ingredientQuery);
      if (!query) return false;
      return [id, ingredient?.name_fa ?? "", ingredient?.name_en ?? ""].some((value) => normalizeFa(value).includes(query));
    })
    .sort((a, b) => b.count - a.count || (a.ingredient?.name_fa ?? a.id).localeCompare(b.ingredient?.name_fa ?? b.id, isFa ? "fa" : "en"))
    .slice(0, 8), [ingredientCounts, ingredientQuery, isFa, ingredientsById]);

  const tagOptions = useMemo(() => recipeTags
    .map(({ tag: slug, count }) => ({ slug, count, tag: tagsBySlug.get(slug) }))
    .filter(({ slug, tag }) => {
      const query = normalizeFa(tagQuery);
      if (!query) return false;
      return [slug, tag?.name_fa ?? "", tag?.name_en ?? ""].some((value) => normalizeFa(value).includes(query));
    })
    .slice(0, 8), [recipeTags, tagQuery, tagsBySlug]);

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

      <CatalogStatusStrip kind="recipes" count={allRecipes.length} lastUpdated={lastUpdated} />

      <PlaylistShelf kind="recipe" />

      {/* Shareable filters; only the clean directory URLs are canonical. */}
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-5 px-4 py-5 sm:px-6 2xl:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-20 lg:row-start-1">
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            aria-controls="recipe-filter-panel"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            className="flex min-h-12 w-full items-center justify-between border-2 border-ink bg-surface px-4 text-start font-mono text-xs font-bold text-ink shadow-hard-sm hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:hidden"
          >
            <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" aria-hidden />{isFa ? "فیلتر دستورها" : "Recipe filters"}</span>
            <span className="font-mono text-[10px] text-ink-soft">{activeFilterCount ? `${activeFilterCount} ${isFa ? "فعال" : "active"}` : (isFa ? "همه" : "All")}</span>
          </button>
          <div id="recipe-filter-panel" className={`${mobileFiltersOpen ? "block" : "hidden"} mt-3 lg:mt-0 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-1`}>
        <div className="space-y-3 border-2 border-ink bg-surface p-3 shadow-hard-sm sm:p-4">
          <div className="flex flex-col gap-2">
            <form key={queryParam} onSubmit={submitQuery} role="search" className="flex min-w-0 flex-1 gap-2">
              <label htmlFor="recipe-query" className="sr-only">{isFa ? "جست‌وجو در دستورها و مواد اولیه" : "Search recipes and ingredients"}</label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                <input
                  id="recipe-query"
                  name="q"
                  type="search"
                  defaultValue={queryParam}
                  placeholder={isFa ? "نام غذا، مادهٔ اولیه مثل مرغ، یا موضوع را جست‌وجو کن" : "Search a dish, ingredient (like chicken), or topic"}
                  className="h-12 w-full border-2 border-ink bg-surface ps-10 pe-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft"
                />
              </div>
              <button type="submit" className="inline-flex min-h-12 shrink-0 items-center gap-2 border-2 border-ink bg-mustard px-3 font-mono text-[10px] font-bold uppercase text-ink-on-accent shadow-hard-sm hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Search className="size-4" aria-hidden />{isFa ? "جست‌وجو" : "Search"}
              </button>
            </form>

            <div className="grid gap-2">
              <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                {isFa ? "زمان فعال" : "Active time"}
                <Select dir={isFa ? "rtl" : "ltr"} value={timeFilter || "all"} onValueChange={(value) => setParam("time", value === "all" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "زمان آماده‌سازی و پخت" : "Preparation and cooking time"} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface-dim">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-[10px]">
                    <SelectItem value="all">{isFa ? "همه" : "Any"}</SelectItem>
                    <SelectItem value="30">{isFa ? "تا ۳۰ دقیقه" : "Up to 30m"}</SelectItem>
                    <SelectItem value="60">{isFa ? "تا ۶۰ دقیقه" : "Up to 60m"}</SelectItem>
                    <SelectItem value="long">{isFa ? "بیش از ۶۰ دقیقه" : "Over 60m"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                {isFa ? "زمان کل" : "Total time"}
                <Select dir={isFa ? "rtl" : "ltr"} value={totalTimeFilter || "all"} onValueChange={(value) => setParam("totalTime", value === "all" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "زمان کل با استراحت و تخمیر" : "Total time including resting and fermentation"} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface-dim">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-[10px]">
                    <SelectItem value="all">{isFa ? "همه" : "Any"}</SelectItem>
                    <SelectItem value="60">{isFa ? "تا ۱ ساعت" : "Up to 1h"}</SelectItem>
                    <SelectItem value="360">{isFa ? "تا ۶ ساعت" : "Up to 6h"}</SelectItem>
                    <SelectItem value="1440">{isFa ? "تا ۲۴ ساعت" : "Up to 24h"}</SelectItem>
                    <SelectItem value="long">{isFa ? "بیش از ۲۴ ساعت" : "Over 24h"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                {t(ui, "sort_label")}
                <Select dir={isFa ? "rtl" : "ltr"} value={sort || "az"} onValueChange={(value) => setParam("sort", value === "az" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={t(ui, "sort_label")} className="h-12 min-w-0 w-full surface-raised-sm px-3 font-mono text-[10px] font-bold text-ink hover:bg-surface-dim">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-2 border-ink font-mono text-[10px]">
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

          <div className="flex flex-wrap items-center gap-2">
            <span className="me-1 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">{t(ui, "filter_world")}:</span>
            <div className="grid w-full gap-1.5" role="radiogroup" aria-label={t(ui, "filter_world")}>
            <FacetOption type="radio" name="recipe-vertical" checked={!verticalParam} onChange={() => pickWorld("")} label={t(ui, "filter_all")} />
            {verticals.map((vertical) => (
              <FacetOption key={vertical.id} type="radio" name="recipe-vertical" checked={verticalParam === vertical.id} onChange={() => pickWorld(vertical.id)} label={isFa ? vertical.name_fa : vertical.name_en} />
            ))}
            </div>
          </div>

          <details className="border-t-2 border-line pt-2">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <SlidersHorizontal className="size-4 text-brand-deep" aria-hidden />
              {isFa ? "فیلترهای دقیق‌تر" : "More precise filters"}
              <span className="text-ink-soft">{selectedIngredientIds.length + selectedTagSlugs.length + Number(Boolean(category)) + Number(Boolean(difficultyParam))}</span>
            </summary>
            <div className="grid gap-4 border-t border-line py-3">
              <div className="space-y-1.5" role="radiogroup" aria-label={t(ui, "filter_category")}>
                <span className="mb-2 block font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">{t(ui, "filter_category")}:</span>
                <FacetOption type="radio" name="recipe-category" checked={!category} onChange={() => setParam("category", "")} label={t(ui, "filter_all")} />
                {categories.map((cat) => <FacetOption key={cat} type="radio" name="recipe-category" checked={category === cat} onChange={() => setParam("category", cat)} label={cat} />)}
              </div>
              <div className="space-y-1.5" role="radiogroup" aria-label={t(ui, "filter_difficulty")}>
                <span className="mb-2 block font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">{t(ui, "filter_difficulty")}:</span>
                <FacetOption type="radio" name="recipe-difficulty" checked={!difficultyParam} onChange={() => setParam("difficulty", "")} label={t(ui, "filter_all")} />
                {DIFFICULTIES.map((item) => <FacetOption key={item} type="radio" name="recipe-difficulty" checked={difficultyParam === item} onChange={() => setParam("difficulty", item)} label={t(difficulty, item)} />)}
              </div>

              <div className="min-w-0 space-y-2">
                <label htmlFor="ingredient-facet" className="flex items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft"><ChefHat className="size-4 text-leaf-deep" aria-hidden />{isFa ? "مواد اولیه؛ باید همهٔ انتخاب‌ها را داشته باشد" : "Ingredients; results must contain every selection"}</label>
                <input id="ingredient-facet" type="search" value={ingredientQuery} onChange={(event) => setIngredientQuery(event.target.value)} placeholder={isFa ? "مثلاً مرغ، آرد، گوجه…" : "Try chicken, flour, tomato…"} className="h-11 w-full border-2 border-ink bg-surface px-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft" />
                {ingredientQuery.trim() && <div className="grid gap-1.5" role="group" aria-label={isFa ? "نتایج مواد اولیه" : "Ingredient matches"}>
                  {ingredientOptions.map(({ id, count, ingredient }) => {
                    const active = selectedIngredientIds.includes(id);
                    return <FacetOption key={id} checked={active} onChange={() => toggleMultiParam("ingredient", id)} label={isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id} count={count} />;
                  })}
                  {ingredientOptions.length === 0 && <span className="text-xs text-ink-soft">{isFa ? "ماده‌ای با این نام پیدا نشد." : "No matching ingredients."}</span>}
                </div>}
                {ingredientOptions.length > 0 && ingredientOptions.every(({ count }) => count === 0) && <p role="status" className="text-xs text-ink-soft">{isFa ? "در دستورهای منتشرشدهٔ فعلی از این مواد استفاده نشده است." : "No currently published recipe uses these ingredients."}</p>}
                {selectedIngredientIds.length > 0 && <div className="flex flex-wrap gap-1.5">{selectedIngredientIds.map((id) => {
                  const ingredient = ingredientsById.get(id);
                  return <button key={id} type="button" onClick={() => toggleMultiParam("ingredient", id)} className="inline-flex min-h-9 items-center gap-1 border-2 border-leaf-deep bg-leaf/20 px-2 font-mono text-[9px] font-bold text-ink hover:bg-leaf/35" aria-label={`${isFa ? "حذف مادهٔ انتخاب‌شده" : "Remove ingredient filter"}: ${isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id}`}>
                    {isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id}<X className="size-3" aria-hidden />
                  </button>;
                })}</div>}
              </div>

              <div className="min-w-0 space-y-2">
                <label htmlFor="recipe-topic-facet" className="flex items-center gap-2 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft"><Hash className="size-4 text-brand-deep" aria-hidden />{isFa ? "موضوع و برچسب؛ همهٔ انتخاب‌ها" : "Topics and tags; all selections"}</label>
                <input id="recipe-topic-facet" type="search" value={tagQuery} onChange={(event) => setTagQuery(event.target.value)} placeholder={isFa ? "جست‌وجوی موضوع…" : "Search topics…"} className="h-11 w-full border-2 border-ink bg-surface px-3 text-sm text-ink shadow-hard-sm placeholder:text-ink-soft" />
                {tagQuery.trim() && <div className="grid gap-1.5" role="group" aria-label={isFa ? "نتایج برچسب‌ها" : "Topic matches"}>
                  {tagOptions.map(({ slug, count, tag }) => <FacetOption key={slug} checked={selectedTagSlugs.includes(slug)} onChange={() => toggleMultiParam("tag", slug)} label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug} count={count} />)}
                  {tagOptions.length === 0 && <span className="text-xs text-ink-soft">{isFa ? "موضوعی پیدا نشد." : "No matching topics."}</span>}
                </div>}
                {selectedTagSlugs.length > 0 && <div className="flex flex-wrap gap-1.5">{selectedTagSlugs.map((slug) => {
                  const tag = tagsBySlug.get(slug);
                  return <button key={slug} type="button" onClick={() => toggleMultiParam("tag", slug)} className="inline-flex min-h-9 items-center gap-1 border-2 border-brand-deep bg-brand/10 px-2 font-mono text-[9px] font-bold text-ink hover:bg-brand/20" aria-label={`${isFa ? "حذف موضوع انتخاب‌شده" : "Remove topic filter"}: ${isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}`}>
                    {isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}<X className="size-3" aria-hidden />
                  </button>;
                })}</div>}
              </div>
            </div>
          </details>
        </div>
          </div>
        </aside>

      {/* ---------------- results ---------------- */}
      <section id="catalog-results" data-reveal className="order-2 min-w-0 scroll-mt-24 bg-cream lg:order-1 lg:col-start-1 lg:row-start-1">
        <div className="w-full py-3 md:py-5">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status" aria-live="polite" aria-atomic="true" className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              <span dir="ltr" className="text-brand-deep">
                {sorted.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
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

          <CatalogPagination pagination={pagination} />
          {sorted.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
              {pagination.items.map((recipe) => (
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

          <CatalogPagination pagination={pagination} showPageSize={false} />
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
    </div>
  );
}
