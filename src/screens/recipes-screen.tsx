"use client";

/**
 * /recipes — the RECIPE FAMILIES directory.
 * Clean full-width toolbar + world/thematic pill navigation + contextual
 * tagGroup ribbon (?tagGroup=heritage|main-ingredient|occasion) +
 * collapsible precision filters & quick-finder + 3-column photo-forward grid.
 */

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChefHat,
  Globe2,
  Hash,
  Search,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, normalizeFa, type Difficulty, useContent } from "@/data/client";
import { dataVertical, getVerticalColor } from "@/lib/vertical-colors";
import { orderVerticals } from "@/lib/vertical-routes";
import { PageHero } from "@/components/layout/page-hero";
import {
  CatalogSidebarLayout,
  FilterSidebarGroup,
  FilterSidebarOption,
} from "@/components/layout/catalog-sidebar-layout";
import { CatalogStatusStrip } from "@/components/layout/catalog-status-strip";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { SectionActionLink } from "@/components/retro/action-link";
import { OccasionSpotlightRow } from "@/components/retro/occasion-spotlight-row";
import { RecipeCard } from "@/components/retro/recipe-card";
import { resolveOccasionSpotlight } from "@/lib/curated-discovery";
import { DEFAULT_SITE_CONFIG, type SiteConfig } from "@/lib/site-config";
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
  siteConfig = DEFAULT_SITE_CONFIG,
}: {
  /** UI5 — SSR calorie badges keyed by slug (absent → no badge) */
  nutritionIndex?: Record<string, RecipeFamilyCalorieSummary>;
  /** D5 — the server-resolved world token (SSR `[data-vertical]`) */
  verticalToken?: string;
  /** Full-text results computed from the server's complete recipe snapshot. */
  recipeSearchMatches?: string[];
  playlists?: PublicPlaylistSummary[];
  siteConfig?: SiteConfig;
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
  const [quickFinderOpen, setQuickFinderOpen] = useState(false);
  const [showAllGroupTags, setShowAllGroupTags] = useState(false);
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
    const includeUnpopulated = activeTagGroup === "occasion" || activeTagGroup === "heritage";
    return tags
      .filter((tag) => {
        if (!allowedGroups.has(tag.group ?? "")) return false;
        const count = recipeTagCountBySlug.get(tag.slug) ?? 0;
        return includeUnpopulated || count > 0;
      })
      .map((tag) => ({
        tag,
        count: recipeTagCountBySlug.get(tag.slug) ?? 0,
      }))
      .sort((a, b) => b.count - a.count || a.tag.name_fa.localeCompare(b.tag.name_fa, "fa"));
  }, [activeTagGroup, tags, recipeTagCountBySlug]);

  const visibleGroupTags = useMemo(() => {
    const populated = groupTags.filter((item) => item.count > 0);
    const empty = groupTags.filter((item) => item.count === 0);
    if (showAllGroupTags || populated.length < 10 || empty.length === 0) {
      return { items: groupTags, hiddenCount: 0 };
    }
    return { items: populated, hiddenCount: empty.length };
  }, [groupTags, showAllGroupTags]);

  const occasionSpotlight = useMemo(() => {
    if (activeTagGroup !== "occasion") return null;
    return resolveOccasionSpotlight({
      spotlight: siteConfig.occasionSpotlight,
      recipes: allRecipes,
      tags,
    });
  }, [activeTagGroup, siteConfig.occasionSpotlight, allRecipes, tags]);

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
  const activeFilterCount =
    Number(Boolean(queryParam)) +
    Number(Boolean(verticalParam)) +
    Number(Boolean(activeTagGroup)) +
    Number(Boolean(category)) +
    Number(Boolean(difficultyParam)) +
    Number(Boolean(timeFilter)) +
    Number(Boolean(totalTimeFilter)) +
    Number(sort !== "az") +
    selectedIngredientIds.length +
    selectedTagSlugs.length;
  const selectTriggerClass = cn(
    "h-11 min-w-0 w-full bg-cream px-3 text-ink",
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
        .filter(({ id, count, ingredient }) => {
          const query = normalizeFa(ingredientQuery);
          if (!query) return count > 0 || selectedIngredientIds.includes(id);
          return [id, ingredient?.name_fa ?? "", ingredient?.name_en ?? ""].some((value) =>
            normalizeFa(value).includes(query),
          );
        })
        .sort(
          (a, b) =>
            Number(selectedIngredientIds.includes(b.id)) - Number(selectedIngredientIds.includes(a.id)) ||
            b.count - a.count ||
            (a.ingredient?.name_fa ?? a.id).localeCompare(b.ingredient?.name_fa ?? b.id, isFa ? "fa" : "en"),
        )
        .slice(0, ingredientQuery.trim() ? 10 : 6),
    [ingredientCounts, ingredientQuery, isFa, ingredientsById, selectedIngredientIds],
  );

  const tagOptions = useMemo(
    () =>
      recipeTags
        .map(({ tag: slug, count }) => ({ slug, count, tag: tagsBySlug.get(slug) }))
        .filter(({ slug, tag }) => {
          const query = normalizeFa(tagQuery);
          if (!query) return true;
          return [slug, tag?.name_fa ?? "", tag?.name_en ?? ""].some((value) =>
            normalizeFa(value).includes(query),
          );
        })
        .sort(
          (a, b) =>
            Number(selectedTagSlugs.includes(b.slug)) - Number(selectedTagSlugs.includes(a.slug)) ||
            b.count - a.count,
        )
        .slice(0, tagQuery.trim() ? 10 : 8),
    [recipeTags, selectedTagSlugs, tagQuery, tagsBySlug],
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

      <main className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6 2xl:max-w-[1280px]">
        <CatalogSidebarLayout
          sidebarTitle={isFa ? "فیلتر دستورها" : "Filter recipes"}
          sidebarLabel={isFa ? "فیلترهای دستور پخت" : "Recipe filters"}
          activeFilterCount={activeFilterCount}
          onClearAll={clearFilters}
          clearLabel={t(ui, "clear")}
          isFa={isFa}
          resultsSummary={
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="font-body text-xs font-bold text-ink-soft"
            >
              <span dir="ltr" className="text-brand-deep">
                {sorted.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
              </span>{" "}
              {t(ui, "results")}
            </p>
          }
          sidebar={
            <>
              <FilterSidebarGroup title={isFa ? "جست‌وجو" : "Search"}>
                <form key={queryParam} onSubmit={submitQuery} role="search" className="flex gap-1.5">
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
                      placeholder={isFa ? "نام غذا، مادهٔ اولیه، موضوع…" : "Dish, ingredient, topic…"}
                      className="h-10 bg-cream ps-9 pe-2 font-body text-xs"
                    />
                  </div>
                  <Button type="submit" variant="mustard" size="icon" className="h-10 w-10 shrink-0">
                    <Search className="size-4" aria-hidden />
                    <span className="sr-only">{isFa ? "جست‌وجو" : "Search"}</span>
                  </Button>
                </form>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={t(ui, "sort_label")}>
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
                    {(verticalParam === "health" || (!verticalParam && Object.keys(nutritionIndex ?? {}).length > 0)) && (
                      <>
                        <SelectItem value="calories">{t(ui, "sort_calories")}</SelectItem>
                        <SelectItem value="calories-desc">{t(ui, "sort_calories_desc")}</SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={t(ui, "filter_world")}>
                <div role="radiogroup" aria-label={t(ui, "filter_world")} className="space-y-1.5">
                  <FilterSidebarOption
                    role="radio"
                    active={!verticalParam}
                    ariaChecked={!verticalParam}
                    label={t(ui, "filter_all")}
                    count={formatCount(allRecipes.length, isFa)}
                    onClick={() => pickWorld("")}
                  />
                  {verticals.map((vertical) => {
                    const active = verticalParam === vertical.id;
                    const vc = getVerticalColor(vertical.color);
                    const count = worldCounts.get(vertical.id) ?? 0;
                    return (
                      <FilterSidebarOption
                        key={vertical.id}
                        role="radio"
                        active={active}
                        ariaChecked={active}
                        dataAttrs={vc.data}
                        onClick={() => pickWorld(active ? "" : vertical.id)}
                        activeClassName="border-border bg-[var(--vertical-primary)] text-[var(--vertical-text)]"
                        leading={
                          <span
                            aria-hidden
                            className={cn(
                              "size-2.5 shrink-0 rounded-full border border-border",
                              active ? "bg-surface" : "bg-[var(--vertical-primary)]",
                            )}
                          />
                        }
                        label={isFa ? vertical.name_fa : vertical.name_en}
                        count={formatCount(count, isFa)}
                      />
                    );
                  })}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "مرور سریع موضوعی" : "Quick browse"}>
                <div role="group" aria-label={isFa ? "مرور سریع موضوعی" : "Quick browse groups"} className="space-y-1.5">
                  {(
                    [
                      { key: "heritage", icon: Globe2, fa: "ملل", en: "Cuisines" },
                      { key: "main-ingredient", icon: UtensilsCrossed, fa: "مواد اولیه", en: "Ingredients" },
                      { key: "occasion", icon: Sparkles, fa: "مناسبت‌ها", en: "Occasions" },
                    ] as const
                  ).map(({ key, icon: Icon, fa, en }) => (
                    <FilterSidebarOption
                      key={key}
                      active={activeTagGroup === key}
                      ariaPressed={activeTagGroup === key}
                      onClick={() => pickTagGroup(key)}
                      leading={<Icon className="size-3.5 shrink-0" aria-hidden />}
                      label={isFa ? fa : en}
                    />
                  ))}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup title={isFa ? "جزئیات پخت" : "Cooking details"}>
                <div className="space-y-2.5">
                  {categories.length > 0 && (
                    <div className="space-y-1">
                      <label className="block font-body text-[11px] font-bold text-ink-soft">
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
                  )}

                  <div className="space-y-1">
                    <label className="block font-body text-[11px] font-bold text-ink-soft">
                      {t(ui, "filter_difficulty")}
                    </label>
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

                  <div className="space-y-1">
                    <label className="block font-body text-[11px] font-bold text-ink-soft">
                      {isFa ? "زمان فعال" : "Active time"}
                    </label>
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

                  <div className="space-y-1">
                    <label className="block font-body text-[11px] font-bold text-ink-soft">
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
              </FilterSidebarGroup>

              <FilterSidebarGroup
                title={isFa ? "مواد اولیه" : "Ingredients"}
                icon={<ChefHat className="size-3.5 text-leaf-deep" aria-hidden />}
              >
                <Input
                  id="ingredient-facet"
                  type="search"
                  value={ingredientQuery}
                  onChange={(event) => setIngredientQuery(event.target.value)}
                  placeholder={isFa ? "مثلاً مرغ، آرد، گوجه…" : "Try chicken, flour, tomato…"}
                  className="h-9 bg-cream px-2.5 font-body text-xs"
                />
                <div
                  className="grid max-h-44 gap-1.5 overflow-y-auto pe-1"
                  role="group"
                  aria-label={isFa ? "نتایج مواد اولیه" : "Ingredient matches"}
                >
                  {ingredientOptions.map(({ id, count, ingredient }) => (
                    <FacetOption
                      key={id}
                      checked={selectedIngredientIds.includes(id)}
                      onChange={() => toggleMultiParam("ingredient", id)}
                      label={isFa ? ingredient?.name_fa ?? id : ingredient?.name_en ?? id}
                      count={count}
                    />
                  ))}
                  {ingredientQuery.trim() && ingredientOptions.length === 0 && (
                    <span className="text-xs text-ink-soft">
                      {isFa ? "ماده‌ای با این نام پیدا نشد." : "No matching ingredients."}
                    </span>
                  )}
                </div>
              </FilterSidebarGroup>

              <FilterSidebarGroup
                title={isFa ? "موضوع و برچسب" : "Topics & tags"}
                icon={<Hash className="size-3.5 text-brand-deep" aria-hidden />}
              >
                <Input
                  id="recipe-topic-facet"
                  type="search"
                  value={tagQuery}
                  onChange={(event) => setTagQuery(event.target.value)}
                  placeholder={isFa ? "جست‌وجوی برچسب…" : "Search topics…"}
                  className="h-9 bg-cream px-2.5 font-body text-xs"
                />
                <div
                  className="grid max-h-48 gap-1.5 overflow-y-auto pe-1"
                  role="group"
                  aria-label={isFa ? "نتایج برچسب‌ها" : "Topic matches"}
                >
                  {tagOptions.map(({ slug, count, tag }) => (
                    <FacetOption
                      key={slug}
                      checked={selectedTagSlugs.includes(slug)}
                      onChange={() => toggleMultiParam("tag", slug)}
                      label={isFa ? tag?.name_fa ?? slug : tag?.name_en ?? slug}
                      count={count}
                    />
                  ))}
                  {tagQuery.trim() && tagOptions.length === 0 && (
                    <span className="text-xs text-ink-soft">
                      {isFa ? "موضوعی پیدا نشد." : "No matching topics."}
                    </span>
                  )}
                </div>
              </FilterSidebarGroup>
            </>
          }
        >
          {/* Main results toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={cn(
                "hidden text-ink-soft lg:block",
                isFa ? "font-body text-sm font-bold" : "font-mono text-xs font-bold uppercase tracking-widest",
              )}
            >
              <span dir="ltr" className="text-brand-deep">
                {sorted.length.toLocaleString(isFa ? "fa-IR" : "en-US")}
              </span>{" "}
              {t(ui, "results")}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={quickFinderOpen ? "mustard" : "neutral"}
                aria-expanded={quickFinderOpen}
                onClick={() => setQuickFinderOpen((open) => !open)}
                className="h-9 gap-1.5 px-3 font-body text-xs font-bold normal-case tracking-normal"
              >
                <Sparkles className="size-3.5 text-brand-deep" aria-hidden />
                <span>{isFa ? "الان چی بپزم؟" : "Quick finder"}</span>
              </Button>
              {hasFilters && <ClearFiltersButton onClick={clearFilters} label={t(ui, "clear")} />}
            </div>
          </div>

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

          {/* Admin-Managed Featured Occasion Row right above the occasions ribbon */}
          {occasionSpotlight && (
            <OccasionSpotlightRow
              spotlight={occasionSpotlight}
              isFa={isFa}
              nutritionIndex={nutritionIndex}
              className="mb-0"
            />
          )}

          {/* Contextual Tag Ribbon when ?tagGroup=heritage|main-ingredient|occasion is active */}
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
                    <SectionActionLink
                      href="/ingredients"
                      label={isFa ? "جست‌وجو با مواد موجود در خانه" : "Open full ingredient finder"}
                      isFa={isFa}
                      size="xs"
                    />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => pickTagGroup("")}
                    className="font-body text-xs font-bold normal-case tracking-normal text-ink-soft hover:text-brand-deep"
                  >
                    <X className="size-3.5" aria-hidden />
                    <span>{isFa ? "بستن" : "Close"}</span>
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant={selectedTagSlugs.length === 0 ? "mustard" : "neutral"}
                  onClick={() => pickGroupTag("")}
                  className="font-body text-xs font-bold normal-case tracking-normal"
                >
                  {isFa ? "همه" : "All"}
                </Button>
                {visibleGroupTags.items.map(({ tag, count }) => {
                  const active = selectedTagSlugs.includes(tag.slug);
                  return (
                    <Button
                      key={tag.slug}
                      type="button"
                      size="xs"
                      variant={active ? "default" : "neutral"}
                      aria-pressed={active}
                      onClick={() => pickGroupTag(tag.slug)}
                      className={cn(
                        "gap-1.5 font-body text-xs font-bold normal-case tracking-normal",
                        count === 0 && !active && "opacity-75",
                      )}
                    >
                      <span>{isFa ? tag.name_fa : tag.name_en}</span>
                      <span dir="ltr" className="opacity-70">
                        {formatCount(count, isFa)}
                      </span>
                    </Button>
                  );
                })}
                {visibleGroupTags.hiddenCount > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setShowAllGroupTags(true)}
                    className="font-body text-xs font-bold normal-case tracking-normal text-brand-deep"
                  >
                    {isFa
                      ? `+ ${formatCount(visibleGroupTags.hiddenCount, true)} مورد بیشتر`
                      : `+ ${visibleGroupTags.hiddenCount} more`}
                  </Button>
                )}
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

          {/* Results + Pagination + Grid */}
          <section id="catalog-results" data-reveal className="scroll-mt-28 bg-cream">
            <CatalogPagination pagination={pagination} sticky={false} />

            {sorted.length > 0 ? (
              <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-3">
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
        </CatalogSidebarLayout>
      </main>

      {playlists.length > 0 && !hasFilters && <PlaylistShelf slot="recipes" playlists={playlists} />}
    </div>
  );
}
