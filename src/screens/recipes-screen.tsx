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
import { Search, SlidersHorizontal, ChefHat, Hash, ListVideo, ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, normalizeFa, type Difficulty, useContent } from "@/data/client";
import { dataVertical } from "@/lib/vertical-colors";
import { PageHero } from "@/components/layout/page-hero";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RecipeQuickFinder } from "@/components/recipe/recipe-quick-finder";
import { ActiveFilterChip, ClearFiltersButton } from "@/components/retro/catalog-filter-controls";
import { FacetOption } from "@/components/retro/facet-option";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { isRecipeSort, sortRecipes, type RecipeSort } from "@/lib/recipes-sort";
import { matchesRecipeFilters, recipeIngredientIds } from "@/lib/public-content-filters";
import { latestContentUpdate } from "@/lib/catalog-last-updated";
import { cn } from "@/lib/utils";

type Sort = RecipeSort;
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "advanced", "professional"];

export function RecipesScreen({
  nutritionIndex,
  verticalToken = "mustard",
  recipeSearchMatches,
  playlists = [],
}: {
  /** UI5 — SSR calorie badges keyed by slug (absent → no badge) */
  nutritionIndex?: Record<string, RecipeFamilyCalorieSummary>;
  /** D5 — the server-resolved world token (SSR `[data-vertical]`) */
  verticalToken?: string;
  /** Full-text results computed from the server's complete recipe snapshot. */
  recipeSearchMatches?: string[];
  playlists?: PublicPlaylistSummary[];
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
  const filterLabelClass = isFa
    ? "font-body text-xs font-semibold text-ink-soft"
    : "font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft";
  const sectionFacetLabelClass = isFa
    ? "font-body text-xs font-semibold text-ink-soft"
    : "font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft";
  const selectTriggerClass = cn(
    "h-11 min-w-0 w-full surface-raised-sm px-3 text-ink hover:bg-surface-dim",
    isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] font-bold",
  );
  const selectContentClass = isFa ? "font-body text-xs" : "font-mono text-[10px]";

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
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        className="[&>div]:2xl:max-w-[1280px] [&>div]:md:py-12"
        title={
          <>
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
          </>
        }
        description={t(ui, "sub")}
      />

      <CatalogStatusStrip kind="recipes" count={allRecipes.length} lastUpdated={lastUpdated} />

      {/* Curated recipe playlists + 30-second "What should I cook?" matcher */}
      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 pt-5 sm:px-6 2xl:max-w-[1280px]">
        {playlists.length > 0 && !hasFilters && (
          <section aria-label={isFa ? "مجموعه‌های منتخب دستورها" : "Curated recipe collections"}>
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <p className="inline-flex items-center gap-2 text-xs font-bold text-ink">
                <ListVideo className="size-4 text-brand-deep" aria-hidden />
                {isFa ? "مجموعه‌های منتخب دستورها" : "Curated recipe collections"}
              </p>
              <Link
                href="/playlists"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-brand-deep hover:underline hover:underline-offset-4"
              >
                {isFa ? "همهٔ مجموعه‌ها" : "All collections"}
                {isFa ? <ArrowLeft className="size-3.5" aria-hidden /> : <ArrowRight className="size-3.5" aria-hidden />}
              </Link>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.slice(0, 3).map((pl) => (
                <Link
                  key={pl.id}
                  href={`/playlists/${pl.slug}`}
                  className="hover-lift flex items-center justify-between gap-3 rounded-base border-2 border-border bg-secondary-background px-3.5 py-2.5 shadow-hard-xs transition-colors hover:bg-surface-dim"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{isFa ? pl.titleFa : pl.titleEn}</p>
                    <p className="mt-0.5 text-[11px] text-ink-soft">
                      {pl.recipeCount.toLocaleString(isFa ? "fa-IR" : "en-US")} {isFa ? "دستور" : "recipes"}
                    </p>
                  </div>
                  {isFa ? <ArrowLeft className="size-4 shrink-0 text-brand-deep" aria-hidden /> : <ArrowRight className="size-4 shrink-0 text-brand-deep" aria-hidden />}
                </Link>
              ))}
            </div>
          </section>
        )}

        <RecipeQuickFinder
          recipes={allRecipes}
          verticals={verticals}
          isFa={isFa}
          initialVertical={verticalParam}
          initialTime={timeFilter === "30" || timeFilter === "60" ? timeFilter : ""}
          initialDifficulty={DIFFICULTIES.includes(difficultyParam as Difficulty) ? (difficultyParam as Difficulty) : ""}
          onApply={(values) => {
            const next = new URLSearchParams(searchParams.toString());
            if (values.time) next.set("time", values.time);
            else next.delete("time");
            if (values.vertical) next.set("vertical", values.vertical);
            else next.delete("vertical");
            if (values.difficulty) next.set("difficulty", values.difficulty);
            else next.delete("difficulty");
            replaceParams(next);
          }}
        />
      </div>

      {/* Shareable filters; only the clean directory URLs are canonical. */}
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-5 px-4 py-5 sm:px-6 2xl:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-[calc(var(--site-header-height,4rem)+1rem)] lg:row-start-1">
          <Button
            type="button"
            variant="outline"
            aria-expanded={mobileFiltersOpen}
            aria-controls="recipe-filter-panel"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            className="min-h-12 w-full justify-between px-4 text-start text-xs font-bold lg:hidden"
          >
            <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4" aria-hidden />{isFa ? "فیلتر دستورها" : "Recipe filters"}</span>
            <span className={cn("text-ink-soft", isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px]")}>{activeFilterCount ? `${activeFilterCount.toLocaleString(isFa ? "fa-IR" : "en-US")} ${isFa ? "فعال" : "active"}` : (isFa ? "همه" : "All")}</span>
          </Button>
          <div id="recipe-filter-panel" className={`${mobileFiltersOpen ? "block" : "hidden"} mt-3 lg:mt-0 lg:block lg:max-h-[calc(100dvh-var(--site-header-height,4rem)-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:p-1`}>
        <div className="space-y-3 rounded-base border-2 border-border bg-secondary-background p-3 shadow-shadow sm:p-4">
          <div className="flex flex-col gap-2">
            <form key={queryParam} onSubmit={submitQuery} role="search" className="flex min-w-0 flex-1 gap-2">
              <label htmlFor="recipe-query" className="sr-only">{isFa ? "جست‌وجو در دستورها و مواد اولیه" : "Search recipes and ingredients"}</label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                <Input
                  id="recipe-query"
                  name="q"
                  type="search"
                  defaultValue={queryParam}
                  placeholder={isFa ? "نام غذا، مادهٔ اولیه مثل مرغ، یا موضوع را جست‌وجو کن" : "Search a dish, ingredient (like chicken), or topic"}
                  className="h-12 ps-10 pe-3 font-body text-sm shadow-hard-sm"
                />
              </div>
              <Button type="submit" variant="mustard" size="sm" className={cn("min-h-12 shrink-0 px-3", isFa ? "font-body text-xs font-bold" : "text-[10px]")}>
                <Search className="size-4" aria-hidden />{isFa ? "جست‌وجو" : "Search"}
              </Button>
            </form>

            <div className="grid gap-2">
              <label className={cn("grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3", filterLabelClass)}>
                {isFa ? "زمان فعال" : "Active time"}
                <Select dir={isFa ? "rtl" : "ltr"} value={timeFilter || "all"} onValueChange={(value) => setParam("time", value === "all" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "زمان آماده‌سازی و پخت" : "Preparation and cooking time"} className={selectTriggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={selectContentClass}>
                    <SelectItem value="all">{isFa ? "همه" : "Any"}</SelectItem>
                    <SelectItem value="30">{isFa ? "تا ۳۰ دقیقه" : "Up to 30m"}</SelectItem>
                    <SelectItem value="60">{isFa ? "تا ۶۰ دقیقه" : "Up to 60m"}</SelectItem>
                    <SelectItem value="long">{isFa ? "بیش از ۶۰ دقیقه" : "Over 60m"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className={cn("grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3", filterLabelClass)}>
                {isFa ? "زمان کل" : "Total time"}
                <Select dir={isFa ? "rtl" : "ltr"} value={totalTimeFilter || "all"} onValueChange={(value) => setParam("totalTime", value === "all" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "زمان کل با استراحت و تخمیر" : "Total time including resting and fermentation"} className={selectTriggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={selectContentClass}>
                    <SelectItem value="all">{isFa ? "همه" : "Any"}</SelectItem>
                    <SelectItem value="60">{isFa ? "تا ۱ ساعت" : "Up to 1h"}</SelectItem>
                    <SelectItem value="360">{isFa ? "تا ۶ ساعت" : "Up to 6h"}</SelectItem>
                    <SelectItem value="1440">{isFa ? "تا ۲۴ ساعت" : "Up to 24h"}</SelectItem>
                    <SelectItem value="long">{isFa ? "بیش از ۲۴ ساعت" : "Over 24h"}</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className={cn("grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3", filterLabelClass)}>
                {t(ui, "sort_label")}
                <Select dir={isFa ? "rtl" : "ltr"} value={sort || "az"} onValueChange={(value) => setParam("sort", value === "az" ? "" : value)}>
                  <SelectTrigger dir={isFa ? "rtl" : "ltr"} aria-label={t(ui, "sort_label")} className={selectTriggerClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={selectContentClass}>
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
            <span className={cn("me-1", isFa ? "font-body text-xs font-semibold text-ink-soft" : "font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft")}>{t(ui, "filter_world")}:</span>
            <div className="grid w-full gap-1.5" role="radiogroup" aria-label={t(ui, "filter_world")}>
            <FacetOption type="radio" name="recipe-vertical" checked={!verticalParam} onChange={() => pickWorld("")} label={t(ui, "filter_all")} />
            {verticals.map((vertical) => (
              <FacetOption key={vertical.id} type="radio" name="recipe-vertical" checked={verticalParam === vertical.id} onChange={() => pickWorld(vertical.id)} label={isFa ? vertical.name_fa : vertical.name_en} />
            ))}
            </div>
          </div>

          <Accordion type="single" collapsible variant="subtle">
            <AccordionItem value="more-filters">
              <AccordionTrigger className={isFa ? "font-body text-xs font-bold" : "font-mono text-[10px] font-bold uppercase tracking-widest"}>
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-brand-deep" aria-hidden />
                  {isFa ? "فیلترهای دقیق‌تر" : "More precise filters"}
                  <span className="text-ink-soft">{(selectedIngredientIds.length + selectedTagSlugs.length + Number(Boolean(category)) + Number(Boolean(difficultyParam))).toLocaleString(isFa ? "fa-IR" : "en-US")}</span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="grid gap-4 border-t border-line pt-3">
                  <div className="space-y-1.5" role="radiogroup" aria-label={t(ui, "filter_category")}>
                    <span className={cn("mb-2 block", sectionFacetLabelClass)}>{t(ui, "filter_category")}:</span>
                    <FacetOption type="radio" name="recipe-category" checked={!category} onChange={() => setParam("category", "")} label={t(ui, "filter_all")} />
                    {categories.map((cat) => <FacetOption key={cat} type="radio" name="recipe-category" checked={category === cat} onChange={() => setParam("category", cat)} label={cat} />)}
                  </div>
                  <div className="space-y-1.5" role="radiogroup" aria-label={t(ui, "filter_difficulty")}>
                    <span className={cn("mb-2 block", sectionFacetLabelClass)}>{t(ui, "filter_difficulty")}:</span>
                    <FacetOption type="radio" name="recipe-difficulty" checked={!difficultyParam} onChange={() => setParam("difficulty", "")} label={t(ui, "filter_all")} />
                    {DIFFICULTIES.map((item) => <FacetOption key={item} type="radio" name="recipe-difficulty" checked={difficultyParam === item} onChange={() => setParam("difficulty", item)} label={t(difficulty, item)} />)}
                  </div>

                  <div className="min-w-0 space-y-2">
                    <label htmlFor="ingredient-facet" className={cn("flex items-center gap-2", sectionFacetLabelClass)}><ChefHat className="size-4 text-leaf-deep" aria-hidden />{isFa ? "مواد اولیه؛ باید همهٔ انتخاب‌ها را داشته باشد" : "Ingredients; results must contain every selection"}</label>
                    <Input id="ingredient-facet" type="search" value={ingredientQuery} onChange={(event) => setIngredientQuery(event.target.value)} placeholder={isFa ? "مثلاً مرغ، آرد، گوجه…" : "Try chicken, flour, tomato…"} className="h-11 px-3 font-body text-sm" />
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
                      const label = isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id;
                      return (
                        <ActiveFilterChip
                          key={id}
                          tone="leaf"
                          label={label}
                          onRemove={() => toggleMultiParam("ingredient", id)}
                          ariaLabel={`${isFa ? "حذف مادهٔ انتخاب‌شده" : "Remove ingredient filter"}: ${label}`}
                        />
                      );
                    })}</div>}
                  </div>

                  <div className="min-w-0 space-y-2">
                    <label htmlFor="recipe-topic-facet" className={cn("flex items-center gap-2", sectionFacetLabelClass)}><Hash className="size-4 text-brand-deep" aria-hidden />{isFa ? "موضوع و برچسب؛ همهٔ انتخاب‌ها" : "Topics and tags; all selections"}</label>
                    <Input id="recipe-topic-facet" type="search" value={tagQuery} onChange={(event) => setTagQuery(event.target.value)} placeholder={isFa ? "جست‌وجوی موضوع…" : "Search topics…"} className="h-11 px-3 font-body text-sm" />
                    {tagQuery.trim() && <div className="grid gap-1.5" role="group" aria-label={isFa ? "نتایج برچسب‌ها" : "Topic matches"}>
                      {tagOptions.map(({ slug, count, tag }) => <FacetOption key={slug} checked={selectedTagSlugs.includes(slug)} onChange={() => toggleMultiParam("tag", slug)} label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug} count={count} />)}
                      {tagOptions.length === 0 && <span className="text-xs text-ink-soft">{isFa ? "موضوعی پیدا نشد." : "No matching topics."}</span>}
                    </div>}
                    {selectedTagSlugs.length > 0 && <div className="flex flex-wrap gap-1.5">{selectedTagSlugs.map((slug) => {
                      const tag = tagsBySlug.get(slug);
                      const label = isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug;
                      return (
                        <ActiveFilterChip
                          key={slug}
                          tone="brand"
                          label={label}
                          onRemove={() => toggleMultiParam("tag", slug)}
                          ariaLabel={`${isFa ? "حذف موضوع انتخاب‌شده" : "Remove topic filter"}: ${label}`}
                        />
                      );
                    })}</div>}
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
          </div>
        </aside>

      {/* ---------------- results ---------------- */}
      <section id="catalog-results" data-reveal className="order-2 min-w-0 scroll-mt-[calc(var(--site-header-height,4rem)+1rem)] bg-cream lg:order-1 lg:col-start-1 lg:row-start-1">
        <div className="w-full py-3 md:py-5">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status" aria-live="polite" aria-atomic="true" className={cn("text-ink-soft", isFa ? "font-body text-sm font-bold" : "font-mono text-xs font-bold uppercase tracking-widest")}>
              <span dir="ltr" className="text-brand-deep">
                {sorted.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
              </span>{" "}
              {t(ui, "results")}
            </p>
            {hasFilters && <ClearFiltersButton onClick={clearFilters} label={t(ui, "clear")} />}
          </div>

          <CatalogPagination pagination={pagination} />
          {sorted.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
              {pagination.items.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} nutrition={nutritionIndex?.[recipe.slug]} />
              ))}
            </div>
          ) : (
            /* CRUMB ate the results — spec empty state */
            <Surface variant="dashed" className="flex flex-col items-center px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {t(ui, "empty")}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_RECIPE</p>
              <ClearFiltersButton variant="empty" onClick={clearFilters} label={t(ui, "clear")} className="mt-6" />
            </Surface>
          )}

          <CatalogPagination pagination={pagination} showPageSize={false} />
          {/* cross-link to the LOG */}
          <p className={cn("mt-10 border-t-2 border-line pt-6 text-center text-ink-soft", isFa ? "font-body text-xs font-semibold" : "font-mono text-[11px] uppercase tracking-widest")}>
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
