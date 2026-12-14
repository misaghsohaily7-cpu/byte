"use client";

/**
 * /recipes — the RECIPE FAMILIES directory.
 * Clean full-width toolbar + world/thematic pill navigation + contextual
 * tagGroup ribbon (?tagGroup=heritage|main-ingredient|occasion) +
 * collapsible precision filters & quick-finder + 3-column photo-forward grid.
 */

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChefHat,
  Globe2,
  Hash,
  Search,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, normalizeFa, type Difficulty, useContent } from "@/data/client";
import { dataVertical, getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals } from "@/lib/vertical-routes";
import { PageHero } from "@/components/layout/page-hero";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { RecipeCard } from "@/components/retro/recipe-card";
import { RecipeQuickFinder } from "@/components/recipe/recipe-quick-finder";
import { PlaylistShelf } from "@/components/retro/playlist-shelf";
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
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";

type Sort = RecipeSort;
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "advanced", "professional"];

const TAG_GROUP_CONFIG = {
  heritage: {
    fa: "غذاهای ملل",
    en: "World Cuisines",
    groups: ["heritage"] as readonly string[],
  },
  "main-ingredient": {
    fa: "مواد اولیه",
    en: "Main Ingredients",
    groups: ["main-ingredient"] as readonly string[],
  },
  occasion: {
    fa: "مناسبت‌ها و وعده‌ها",
    en: "Occasions & Meals",
    groups: ["occasion", "meal-time"] as readonly string[],
  },
} as const;

type RecipeTagGroupKey = keyof typeof TAG_GROUP_CONFIG;

function isRecipeTagGroupKey(value: string): value is RecipeTagGroupKey {
  return value in TAG_GROUP_CONFIG;
}

function formatCount(value: number, isFa: boolean): string {
  return isFa ? toPersianDigits(value.toLocaleString("en-US")) : value.toLocaleString("en-US");
}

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
  const difficulty = UI.difficulty as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const verticalParam = searchParams.get("vertical") ?? "";
  const rawTagGroup = searchParams.get("tagGroup") ?? "";
  const activeTagGroup: RecipeTagGroupKey | "" = isRecipeTagGroupKey(rawTagGroup) ? rawTagGroup : "";
  const categoryParam = searchParams.get("category") ?? "";
  const difficultyParam = searchParams.get("difficulty") ?? "";
  const rawSort = searchParams.get("sort") ?? "";
  const sort: Sort = isRecipeSort(rawSort) ? rawSort : "az";
  const queryParam = searchParams.get("q") ?? "";
  const searchParamsKey = searchParams.toString();
  const [ingredientQuery, setIngredientQuery] = useState("");
  const [tagQuery, setTagQuery] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [quickFinderOpen, setQuickFinderOpen] = useState(false);
  const selectedIngredientIds = useMemo(
    () => [...new Set(new URLSearchParams(searchParamsKey).getAll("ingredient"))],
    [searchParamsKey],
  );
  const selectedTagSlugs = useMemo(
    () => [...new Set(new URLSearchParams(searchParamsKey).getAll("tag"))],
    [searchParamsKey],
  );
  const rawTimeFilter = searchParams.get("time") ?? "";
  const timeFilter = ["30", "60", "long"].includes(rawTimeFilter) ? rawTimeFilter : "";
  const maxActiveMinutes = timeFilter === "30" ? 30 : timeFilter === "60" ? 60 : undefined;
  const minActiveMinutes = timeFilter === "long" ? 61 : undefined;
  const rawTotalTimeFilter = searchParams.get("totalTime") ?? "";
  const totalTimeFilter = ["60", "360", "1440", "long"].includes(rawTotalTimeFilter) ? rawTotalTimeFilter : "";
  const maxTotalMinutes =
    totalTimeFilter === "60" ? 60 : totalTimeFilter === "360" ? 360 : totalTimeFilter === "1440" ? 1440 : undefined;
  const minTotalMinutes = totalTimeFilter === "long" ? 1441 : undefined;

  const verticals = orderVerticals(getVerticals());
  const activeVertical = verticals.find((v) => v.id === verticalParam);
  const ingredientsById = useMemo(
    () => new Map(getIngredients().map((ingredient) => [ingredient.id, ingredient])),
    [getIngredients],
  );
  const tags = useMemo(() => getTags(), [getTags]);
  const tagsBySlug = useMemo(() => new Map(tags.map((tag) => [tag.slug, tag])), [tags]);
  const serverSearchMatches = useMemo(
    () => (recipeSearchMatches ? new Set(recipeSearchMatches) : null),
    [recipeSearchMatches],
  );
  const recipeTags = useMemo(() => getRecipeTags(), [getRecipeTags]);
  const recipeTagCountBySlug = useMemo(
    () => new Map(recipeTags.map((entry) => [entry.tag, entry.count])),
    [recipeTags],
  );
  const allRecipes = useMemo(() => getRecipes(), [getRecipes]);
  const lastUpdated = useMemo(
    () => latestContentUpdate(allRecipes.map((recipe) => recipe.updated_at)),
    [allRecipes],
  );
  const worldCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const recipe of allRecipes) {
      counts.set(recipe.vertical, (counts.get(recipe.vertical) ?? 0) + 1);
    }
    return counts;
  }, [allRecipes]);
  const ingredientCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const recipe of allRecipes) {
      for (const ingredientId of recipeIngredientIds(recipe)) {
        counts.set(ingredientId, (counts.get(ingredientId) ?? 0) + 1);
      }
    }
    return counts;
  }, [allRecipes]);

  const groupTags = useMemo(() => {
    if (!activeTagGroup) return [];
    const allowedGroups = new Set(TAG_GROUP_CONFIG[activeTagGroup].groups);
    return tags
      .filter((tag) => allowedGroups.has(tag.group ?? "") && (recipeTagCountBySlug.get(tag.slug) ?? 0) > 0)
      .map((tag) => ({
        tag,
        count: recipeTagCountBySlug.get(tag.slug) ?? 0,
      }))
      .sort((a, b) => b.count - a.count || a.tag.name_fa.localeCompare(b.tag.name_fa, "fa"));
  }, [activeTagGroup, tags, recipeTagCountBySlug]);

  const groupTagSlugSet = useMemo(() => {
    if (!activeTagGroup) return null;
    return new Set(groupTags.map(({ tag }) => tag.slug));
  }, [activeTagGroup, groupTags]);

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
  const category = categories.includes(categoryParam) ? categoryParam : "";

  const filtered = useMemo(
    () =>
      worldFiltered.filter((recipe) => {
        const matchesFacets = matchesRecipeFilters(
          recipe,
          {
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
          },
          ingredientsById,
          tagsBySlug,
        );
        const matchesQuery = !queryParam || !serverSearchMatches || serverSearchMatches.has(recipe.slug);
        const matchesTagGroup =
          !groupTagSlugSet ||
          selectedTagSlugs.length > 0 ||
          recipe.tags.some((slug) => groupTagSlugSet.has(slug));
        return matchesFacets && matchesQuery && matchesTagGroup;
      }),
    [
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
      groupTagSlugSet,
    ],
  );

  const sorted = useMemo(
    () =>
      sortRecipes(filtered, sort, {
        isFa,
        kcalOf: (slug) => {
          const s = nutritionIndex?.[slug];
          return s ? (sort === "calories-desc" ? s.maxPerServingKcal : s.minPerServingKcal) : null;
        },
      }),
    [filtered, sort, isFa, nutritionIndex],
  );
  const pagination = useCatalogPagination(sorted);

  const advancedCount =
    selectedIngredientIds.length +
    selectedTagSlugs.length +
    Number(Boolean(category)) +
    Number(Boolean(totalTimeFilter));
  const hasFilters = Boolean(
    queryParam ||
      verticalParam ||
      activeTagGroup ||
      category ||
      difficultyParam ||
      timeFilter ||
      totalTimeFilter ||
      sort !== "az" ||
      selectedIngredientIds.length ||
      selectedTagSlugs.length,
  );
  const selectTriggerClass = cn(
    "h-11 min-w-0 w-full rounded-base border-2 border-border bg-cream px-3 text-ink shadow-hard-xs transition-colors hover:bg-surface-dim",
    isFa ? "font-body text-xs font-bold" : "font-mono text-[11px] font-bold",
  );
  const selectContentClass = isFa ? "font-body text-xs" : "font-mono text-[11px]";

  function clearFilters() {
    setIngredientQuery("");
    setTagQuery("");
    replaceParams(new URLSearchParams());
  }

  function pickWorld(id: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (id) next.set("vertical", id);
    else next.delete("vertical");
    const nextCategories = new Set(getRecipes(id || undefined).map((r) => r.category));
    if (category && !nextCategories.has(category)) next.delete("category");
    replaceParams(next);
  }

  function pickTagGroup(key: RecipeTagGroupKey | "") {
    const next = new URLSearchParams(searchParams.toString());
    if (!key || key === activeTagGroup) {
      next.delete("tagGroup");
      next.delete("tag");
    } else {
      next.set("tagGroup", key);
      next.delete("tag");
    }
    replaceParams(next);
  }

  function pickGroupTag(slug: string) {
    const next = new URLSearchParams(searchParams.toString());
    const current = next.getAll("tag");
    next.delete("tag");
    if (!slug) {
      replaceParams(next);
      return;
    }
    if (current.length === 1 && current[0] === slug) {
      replaceParams(next);
      return;
    }
    next.append("tag", slug);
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

  const ingredientOptions = useMemo(
    () =>
      [...ingredientsById.values()]
        .map((ingredient) => ({ id: ingredient.id, count: ingredientCounts.get(ingredient.id) ?? 0, ingredient }))
        .filter(({ id, ingredient }) => {
          const query = normalizeFa(ingredientQuery);
          if (!query) return false;
          return [id, ingredient?.name_fa ?? "", ingredient?.name_en ?? ""].some((value) =>
            normalizeFa(value).includes(query),
          );
        })
        .sort(
          (a, b) =>
            b.count - a.count ||
            (a.ingredient?.name_fa ?? a.id).localeCompare(b.ingredient?.name_fa ?? b.id, isFa ? "fa" : "en"),
        )
        .slice(0, 8),
    [ingredientCounts, ingredientQuery, isFa, ingredientsById],
  );

  const tagOptions = useMemo(
    () =>
      recipeTags
        .map(({ tag: slug, count }) => ({ slug, count, tag: tagsBySlug.get(slug) }))
        .filter(({ slug, tag }) => {
          const query = normalizeFa(tagQuery);
          if (!query) return false;
          return [slug, tag?.name_fa ?? "", tag?.name_en ?? ""].some((value) =>
            normalizeFa(value).includes(query),
          );
        })
        .slice(0, 8),
    [recipeTags, tagQuery, tagsBySlug],
  );

  const activeGroupLabel = activeTagGroup
    ? isFa
      ? TAG_GROUP_CONFIG[activeTagGroup].fa
      : TAG_GROUP_CONFIG[activeTagGroup].en
    : "";

  return (
    <div key={verticalToken} className="flex flex-1 flex-col bg-cream" {...dataVertical(verticalToken)}>
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        className="[&>div]:2xl:max-w-[1280px] [&>div]:py-4 [&>div]:sm:py-8"
        title={
          <>
            {t(ui, "title")}
            {activeVertical ? (
              <span className="text-ink-soft">
                {" "}
                / {isFa ? activeVertical.name_fa : activeVertical.name_en}
                {(isFa ? activeVertical.subtitle_fa : activeVertical.subtitle_en) ? (
                  <> · {isFa ? activeVertical.subtitle_fa : activeVertical.subtitle_en}</>
                ) : null}
              </span>
            ) : activeGroupLabel ? (
              <span className="text-brand-deep"> / {activeGroupLabel}</span>
            ) : null}
          </>
        }
        description={t(ui, "sub")}
      />

      <CatalogStatusStrip kind="recipes" count={allRecipes.length} lastUpdated={lastUpdated} />

      <main className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:space-y-5 sm:px-6 sm:py-6 2xl:max-w-[1280px]">
        {/* 1. World filter pills + quick thematic group buttons */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          <div
            role="radiogroup"
            aria-label={t(ui, "filter_world")}
            className="no-scrollbar flex w-full max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1 pe-4 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0 sm:pe-0"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!verticalParam}
              onClick={() => pickWorld("")}
              className={cn(
                "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                !verticalParam
                  ? "border-border bg-mustard text-ink-on-accent shadow-hard-xs"
                  : "border-border/60 bg-surface text-ink hover:border-border",
              )}
            >
              <span>{t(ui, "filter_all")}</span>
              <span dir="ltr" className="opacity-75">
                ({formatCount(allRecipes.length, isFa)})
              </span>
            </button>
            {verticals.map((vertical) => {
              const active = verticalParam === vertical.id;
              const vc = getVerticalColor(vertical.color);
              const count = worldCounts.get(vertical.id) ?? 0;
              return (
                <button
                  key={vertical.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  {...vc.data}
                  onClick={() => pickWorld(active ? "" : vertical.id)}
                  className={cn(
                    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                    active
                      ? "border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)] shadow-hard-xs"
                      : "border-border/60 bg-surface text-ink hover:border-border",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 shrink-0 rounded-full border border-border",
                      active ? "bg-surface" : "bg-[var(--vertical-primary)]",
                    )}
                  />
                  <span>{isFa ? vertical.name_fa : vertical.name_en}</span>
                  <span dir="ltr" className="opacity-75">
                    ({formatCount(count, isFa)})
                  </span>
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label={isFa ? "مرور سریع موضوعی" : "Quick browse groups"}
            className="no-scrollbar flex w-full max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 pe-4 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0 sm:pe-0"
          >
            {(
              [
                { key: "heritage", icon: Globe2, fa: "ملل", en: "Cuisines" },
                { key: "main-ingredient", icon: UtensilsCrossed, fa: "مواد اولیه", en: "Ingredients" },
                { key: "occasion", icon: Sparkles, fa: "مناسبت‌ها", en: "Occasions" },
              ] as const
            ).map(({ key, icon: Icon, fa, en }) => {
              const active = activeTagGroup === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickTagGroup(key)}
                  className={cn(
                    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-3 py-1.5 font-body text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                    active
                      ? "border-border bg-brand-deep text-surface shadow-hard-xs"
                      : "border-border/60 bg-surface text-brand-deep hover:border-border",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  <span>{isFa ? fa : en}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Clean horizontal Search + Core Filters Toolbar */}
        <Surface variant="raised-sm" className="space-y-3 bg-surface p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <form key={queryParam} onSubmit={submitQuery} role="search" className="flex w-full min-w-0 gap-2 sm:min-w-[14rem] sm:flex-1">
              <label htmlFor="recipe-query" className="sr-only">
                {isFa ? "جست‌وجو در دستورها و مواد اولیه" : "Search recipes and ingredients"}
              </label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                <Input
                  id="recipe-query"
                  name="q"
                  type="search"
                  defaultValue={queryParam}
                  placeholder={isFa ? "نام غذا، مادهٔ اولیه مثل مرغ، یا موضوع…" : "Search dish, ingredient (chicken), or topic…"}
                  className="h-11 bg-cream ps-10 pe-3 font-body text-sm"
                />
              </div>
              <Button type="submit" variant="mustard" size="icon" className="h-11 w-11 shrink-0">
                <Search className="size-4" aria-hidden />
                <span className="sr-only">{isFa ? "جست‌وجو" : "Search"}</span>
              </Button>
            </form>

            <div className={cn("w-[calc(50%-0.25rem)] sm:w-40", !advancedOpen && "hidden sm:block")}>
              <Select
                dir={isFa ? "rtl" : "ltr"}
                value={timeFilter || "all"}
                onValueChange={(value) => setParam("time", value === "all" ? "" : value)}
              >
                <SelectTrigger aria-label={isFa ? "زمان آماده‌سازی و پخت" : "Active time"} className={selectTriggerClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={selectContentClass}>
                  <SelectItem value="all">{isFa ? "زمان: همه" : "Time: Any"}</SelectItem>
                  <SelectItem value="30">{isFa ? "تا ۳۰ دقیقه" : "Up to 30m"}</SelectItem>
                  <SelectItem value="60">{isFa ? "تا ۶۰ دقیقه" : "Up to 60m"}</SelectItem>
                  <SelectItem value="long">{isFa ? "بیش از ۶۰ دقیقه" : "Over 60m"}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className={cn("w-[calc(50%-0.25rem)] sm:w-40", !advancedOpen && "hidden sm:block")}>
              <Select
                dir={isFa ? "rtl" : "ltr"}
                value={difficultyParam || "all"}
                onValueChange={(value) => setParam("difficulty", value === "all" ? "" : value)}
              >
                <SelectTrigger aria-label={t(ui, "filter_difficulty")} className={selectTriggerClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={selectContentClass}>
                  <SelectItem value="all">{isFa ? "سختی: همه" : "Level: All"}</SelectItem>
                  {DIFFICULTIES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {t(difficulty, item)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-[8.5rem] flex-1 sm:w-44 sm:flex-none">
              <Select
                dir={isFa ? "rtl" : "ltr"}
                value={sort || "az"}
                onValueChange={(value) => setParam("sort", value === "az" ? "" : value)}
              >
                <SelectTrigger aria-label={t(ui, "sort_label")} className={selectTriggerClass}>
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
            </div>

            <Button
              type="button"
              variant={advancedOpen || advancedCount > 0 || Boolean(timeFilter || difficultyParam) ? "mustard" : "outline"}
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((open) => !open)}
              className="h-11 shrink-0 gap-1.5 bg-cream px-3 font-body text-xs font-bold"
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              <span>{isFa ? "فیلترهای دقیق" : "More filters"}</span>
              {advancedCount > 0 && (
                <span dir="ltr" className="rounded-sm bg-ink px-1.5 py-0.5 text-[10px] text-cream">
                  {formatCount(advancedCount, isFa)}
                </span>
              )}
            </Button>

            <Button
              type="button"
              variant={quickFinderOpen ? "ink" : "outline"}
              aria-expanded={quickFinderOpen}
              onClick={() => setQuickFinderOpen((open) => !open)}
              className="h-11 shrink-0 gap-1.5 bg-cream px-3 font-body text-xs font-bold"
            >
              <Sparkles className="size-4 text-brand-deep" aria-hidden />
              <span>{isFa ? "الان چی بپزم؟" : "Quick finder"}</span>
            </Button>
          </div>

          {advancedOpen && (
            <div className="grid gap-4 border-t border-line pt-4 md:grid-cols-3">
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <label className="block font-body text-xs font-bold text-ink">
                    {t(ui, "filter_category")}
                  </label>
                  <Select
                    dir={isFa ? "rtl" : "ltr"}
                    value={category || "all"}
                    onValueChange={(value) => setParam("category", value === "all" ? "" : value)}
                  >
                    <SelectTrigger aria-label={t(ui, "filter_category")} className={selectTriggerClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={selectContentClass}>
                      <SelectItem value="all">{t(ui, "filter_all")}</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-body text-xs font-bold text-ink">
                    {isFa ? "زمان کل با استراحت" : "Total time"}
                  </label>
                  <Select
                    dir={isFa ? "rtl" : "ltr"}
                    value={totalTimeFilter || "all"}
                    onValueChange={(value) => setParam("totalTime", value === "all" ? "" : value)}
                  >
                    <SelectTrigger aria-label={isFa ? "زمان کل با استراحت" : "Total time"} className={selectTriggerClass}>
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
                </div>
              </div>

              <div className="min-w-0 space-y-2">
                <label htmlFor="ingredient-facet" className="flex items-center gap-1.5 font-body text-xs font-bold text-ink">
                  <ChefHat className="size-4 text-leaf-deep" aria-hidden />
                  {isFa ? "مواد اولیه" : "Ingredients"}
                </label>
                <Input
                  id="ingredient-facet"
                  type="search"
                  value={ingredientQuery}
                  onChange={(event) => setIngredientQuery(event.target.value)}
                  placeholder={isFa ? "مثلاً مرغ، آرد، گوجه…" : "Try chicken, flour, tomato…"}
                  className="h-10 bg-cream px-3 font-body text-sm"
                />
                {ingredientQuery.trim() && (
                  <div className="grid max-h-44 gap-1.5 overflow-y-auto pe-1" role="group" aria-label={isFa ? "نتایج مواد اولیه" : "Ingredient matches"}>
                    {ingredientOptions.map(({ id, count, ingredient }) => (
                      <FacetOption
                        key={id}
                        checked={selectedIngredientIds.includes(id)}
                        onChange={() => toggleMultiParam("ingredient", id)}
                        label={isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id}
                        count={count}
                      />
                    ))}
                    {ingredientOptions.length === 0 && (
                      <span className="text-xs text-ink-soft">
                        {isFa ? "ماده‌ای با این نام پیدا نشد." : "No matching ingredients."}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <label htmlFor="recipe-topic-facet" className="flex items-center gap-1.5 font-body text-xs font-bold text-ink">
                  <Hash className="size-4 text-brand-deep" aria-hidden />
                  {isFa ? "موضوع و برچسب" : "Topics & tags"}
                </label>
                <Input
                  id="recipe-topic-facet"
                  type="search"
                  value={tagQuery}
                  onChange={(event) => setTagQuery(event.target.value)}
                  placeholder={isFa ? "جست‌وجوی برچسب…" : "Search topics…"}
                  className="h-10 bg-cream px-3 font-body text-sm"
                />
                {tagQuery.trim() && (
                  <div className="grid max-h-44 gap-1.5 overflow-y-auto pe-1" role="group" aria-label={isFa ? "نتایج برچسب‌ها" : "Topic matches"}>
                    {tagOptions.map(({ slug, count, tag }) => (
                      <FacetOption
                        key={slug}
                        checked={selectedTagSlugs.includes(slug)}
                        onChange={() => toggleMultiParam("tag", slug)}
                        label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}
                        count={count}
                      />
                    ))}
                    {tagOptions.length === 0 && (
                      <span className="text-xs text-ink-soft">
                        {isFa ? "موضوعی پیدا نشد." : "No matching topics."}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </Surface>

        {/* Optional on-demand quick finder */}
        {quickFinderOpen && (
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
        )}

        {/* 3. Contextual Tag Ribbon when ?tagGroup=heritage|main-ingredient|occasion is active */}
        {activeTagGroup && groupTags.length > 0 && (
          <section
            aria-label={activeGroupLabel}
            className="rounded-base border-2 border-border bg-surface p-3.5 shadow-hard-xs sm:p-4"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span aria-hidden className="inline-block h-4 w-1 rounded-full bg-brand" />
                <h2 className="font-display text-sm font-bold sm:text-base">{activeGroupLabel}</h2>
              </div>
              <div className="flex items-center gap-3">
                {activeTagGroup === "main-ingredient" && (
                  <Link
                    href="/ingredients"
                    className="inline-flex items-center gap-1 rounded-base border-2 border-border bg-mustard px-2.5 py-1 font-body text-xs font-bold text-ink-on-accent shadow-hard-xs transition-colors hover:bg-brand hover:text-surface"
                  >
                    {isFa ? "جست‌وجوی ترکیبی مواد (یخچال‌گردی)" : "Open full ingredient finder"}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => pickTagGroup("")}
                  className="inline-flex items-center gap-1 font-body text-xs font-bold text-ink-soft hover:text-brand-deep"
                >
                  <X className="size-3.5" aria-hidden />
                  <span>{isFa ? "بستن" : "Close"}</span>
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => pickGroupTag("")}
                className={cn(
                  "inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-base border-2 px-2.5 py-1 font-body text-xs font-bold transition-colors",
                  selectedTagSlugs.length === 0
                    ? "border-border bg-mustard text-ink-on-accent"
                    : "border-border/50 bg-cream text-ink hover:border-border",
                )}
              >
                {isFa ? "همه" : "All"}
              </button>
              {groupTags.map(({ tag, count }) => {
                const active = selectedTagSlugs.includes(tag.slug);
                return (
                  <button
                    key={tag.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => pickGroupTag(tag.slug)}
                    className={cn(
                      "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-base border-2 px-2.5 py-1 font-body text-xs font-bold transition-colors",
                      active
                        ? "border-border bg-brand-deep text-surface"
                        : "border-border/50 bg-cream text-ink hover:border-border",
                    )}
                  >
                    <span>{isFa ? tag.name_fa : tag.name_en}</span>
                    <span dir="ltr" className="opacity-70">
                      {formatCount(count, isFa)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Active ingredient & tag filter chips */}
        {(selectedIngredientIds.length > 0 || selectedTagSlugs.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedIngredientIds.map((id) => {
              const ingredient = ingredientsById.get(id);
              const label = isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id;
              return (
                <ActiveFilterChip
                  key={`ing-${id}`}
                  tone="leaf"
                  label={label}
                  onRemove={() => toggleMultiParam("ingredient", id)}
                  ariaLabel={`${isFa ? "حذف مادهٔ انتخاب‌شده" : "Remove ingredient filter"}: ${label}`}
                />
              );
            })}
            {selectedTagSlugs.map((slug) => {
              const tag = tagsBySlug.get(slug);
              const label = isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug;
              return (
                <ActiveFilterChip
                  key={`tag-${slug}`}
                  tone="brand"
                  label={label}
                  onRemove={() => toggleMultiParam("tag", slug)}
                  ariaLabel={`${isFa ? "حذف موضوع انتخاب‌شده" : "Remove topic filter"}: ${label}`}
                />
              );
            })}
          </div>
        )}

        {/* 4. Results header + Pagination + 3-column Recipe Grid */}
        <section id="catalog-results" data-reveal className="scroll-mt-28 bg-cream">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={cn(
                "text-ink-soft",
                isFa ? "font-body text-sm font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
              )}
            >
              <span dir="ltr" className="text-brand-deep">
                {sorted.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
              </span>{" "}
              {t(ui, "results")}
            </p>
            {hasFilters && <ClearFiltersButton onClick={clearFilters} label={t(ui, "clear")} />}
          </div>

          <CatalogPagination pagination={pagination} sticky={false} />

          {sorted.length > 0 ? (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-3">
              {pagination.items.map((recipe) => (
                <RecipeCard key={recipe.slug} recipe={recipe} nutrition={nutritionIndex?.[recipe.slug]} />
              ))}
            </div>
          ) : (
            <Surface variant="dashed" className="mt-5 flex flex-col items-center px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {t(ui, "empty")}
              </p>
              <ClearFiltersButton onClick={clearFilters} label={t(ui, "clear")} className="mt-5" />
            </Surface>
          )}

          {pagination.pageCount > 1 && (
            <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
          )}
        </section>
      </main>

      {playlists.length > 0 && !hasFilters && <PlaylistShelf slot="recipes" playlists={playlists} />}
    </div>
  );
}
