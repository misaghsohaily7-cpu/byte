"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, ChefHat, Search, Sparkles, X } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import type { Ingredient } from "@/data/types";
import { orderVerticals } from "@/lib/vertical-routes";
import { toPersianDigits } from "@/lib/design/numbers";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import {
  buildFacetedIngredientList,
  buildRecipeIngredientIndex,
  findRecipesByIngredients,
  INGREDIENT_TYPE_LABELS,
  pickPopularIngredients,
  type IngredientMatchedRecipe,
  type IngredientMatchMode,
} from "@/lib/ingredient-finder";
import { PageHero } from "@/components/layout/page-hero";
import { CatalogPagination } from "@/components/layout/catalog-pagination";
import { useCatalogPagination } from "@/hooks/use-catalog-pagination";
import { RecipeCard } from "@/components/retro/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

const INGREDIENT_TYPES: readonly Ingredient["type"][] = [
  "additive",
  "flour",
  "fat",
  "leaven",
  "water",
  "salt",
];

function MatchRecipeTile({
  entry,
  nutrition,
  isFa,
  fmt,
  showMatchMeta,
}: {
  entry: IngredientMatchedRecipe;
  nutrition?: RecipeFamilyCalorieSummary;
  isFa: boolean;
  fmt: (n: number) => string;
  showMatchMeta: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {showMatchMeta && entry.selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border-2 border-border bg-surface-dim px-2.5 py-1.5 text-[11px] font-bold text-ink">
          <span className="inline-flex items-center gap-1 text-brand-deep">
            <Check className="size-3.5" aria-hidden />
            {isFa
              ? `${fmt(entry.matchedCount)} از ${fmt(entry.selectedCount)} ماده انتخابی`
              : `${entry.matchedCount}/${entry.selectedCount} matched`}
          </span>
          <span className="font-body text-ink-soft">
            {isFa
              ? `کل مواد: ${fmt(entry.totalIngredients)}`
              : `${entry.totalIngredients} total`}
          </span>
        </div>
      )}
      <RecipeCard recipe={entry.recipe} nutrition={nutrition} />
    </div>
  );
}

/**
 * Interactive multi-select Ingredient Finder (`/ingredients`):
 * search any ingredient, tick multiple items together, see live compatible counts,
 * and narrow recipes strictly (ALL selected) or by best overlap (ANY).
 */
export function IngredientsScreen({
  nutritionIndex = {},
}: {
  nutritionIndex?: Record<string, RecipeFamilyCalorieSummary>;
} = {}) {
  const { getRecipes, getIngredients, getVerticals, getTags } = useContent();
  const { t, isFa } = useLanguage();
  const ui = (UI.ingredients ?? {}) as Record<string, string>;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();

  const [ingredientQuery, setIngredientQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [mobileChecklistOpen, setMobileChecklistOpen] = useState(false);

  const selectedIngredientIds = useMemo(
    () => [...new Set(new URLSearchParams(searchParamsKey).getAll("ingredient").filter(Boolean))],
    [searchParamsKey],
  );
  const selectedTagSlugs = useMemo(
    () => [...new Set(new URLSearchParams(searchParamsKey).getAll("tag").filter(Boolean))],
    [searchParamsKey],
  );
  const verticalParam = searchParams.get("vertical") ?? "";
  const modeParam: IngredientMatchMode = searchParams.get("mode") === "any" ? "any" : "all";

  const recipes = useMemo(() => getRecipes(), [getRecipes]);
  const ingredients = useMemo(() => getIngredients(), [getIngredients]);
  const ingredientsById = useMemo(
    () => new Map(ingredients.map((item) => [item.id, item])),
    [ingredients],
  );
  const tagsBySlug = useMemo(
    () => new Map(getTags().map((item) => [item.slug, item])),
    [getTags],
  );
  const verticals = useMemo(() => orderVerticals(getVerticals()), [getVerticals]);
  const ingredientIndex = useMemo(() => buildRecipeIngredientIndex(recipes), [recipes]);

  const { matches, closestMatches, baseRecipes } = useMemo(
    () =>
      findRecipesByIngredients({
        recipes,
        ingredientIndex,
        selectedIngredientIds,
        selectedTagSlugs,
        vertical: verticalParam,
        mode: modeParam,
      }),
    [recipes, ingredientIndex, selectedIngredientIds, selectedTagSlugs, verticalParam, modeParam],
  );

  const narrowedRecipes = useMemo(() => matches.map((m) => m.recipe), [matches]);

  const facetedIngredients = useMemo(
    () =>
      buildFacetedIngredientList({
        ingredients,
        baseRecipes,
        narrowedRecipes,
        ingredientIndex,
        selectedIngredientIds,
        query: ingredientQuery,
        typeFilter,
      }),
    [ingredients, baseRecipes, narrowedRecipes, ingredientIndex, selectedIngredientIds, ingredientQuery, typeFilter],
  );

  const popularIngredients = useMemo(
    () =>
      pickPopularIngredients({
        ingredients,
        baseRecipes,
        ingredientIndex,
        limit: 12,
      }),
    [ingredients, baseRecipes, ingredientIndex],
  );

  const availableTypes = useMemo(() => {
    const usedIds = new Set<string>();
    for (const r of baseRecipes) {
      for (const id of ingredientIndex.get(r.slug) ?? []) usedIds.add(id);
    }
    const presentTypes = new Set<Ingredient["type"]>();
    for (const id of usedIds) {
      const ing = ingredientsById.get(id);
      if (ing) presentTypes.add(ing.type);
    }
    return INGREDIENT_TYPES.filter((typeKey) => presentTypes.has(typeKey));
  }, [baseRecipes, ingredientIndex, ingredientsById]);

  const pagination = useCatalogPagination(matches);

  const fmt = (n: number) =>
    isFa ? toPersianDigits(String(n)) : n.toLocaleString("en-US");

  function replaceParams(next: URLSearchParams) {
    next.delete("page");
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function toggleMultiParam(key: "ingredient" | "tag", value: string) {
    const next = new URLSearchParams(searchParamsKey);
    const existing = next.getAll(key);
    next.delete(key);
    const updated = existing.includes(value)
      ? existing.filter((item) => item !== value)
      : [...existing, value];
    updated.forEach((item) => next.append(key, item));
    replaceParams(next);
  }

  function setSingleParam(key: "vertical" | "mode", value: string) {
    const next = new URLSearchParams(searchParamsKey);
    if (value) next.set(key, value);
    else next.delete(key);
    replaceParams(next);
  }

  function clearAllSelections() {
    setIngredientQuery("");
    setTypeFilter("");
    replaceParams(new URLSearchParams());
  }

  const hasSelections =
    selectedIngredientIds.length > 0 || selectedTagSlugs.length > 0 || Boolean(verticalParam);

  return (
    <div className="flex flex-1 flex-col bg-cream">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={t(ui, "kicker")}
        title={t(ui, "title")}
        description={t(ui, "sub")}
        className="[&>div]:2xl:max-w-[1280px]"
      >
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-body text-xs font-bold">
            {isFa
              ? `${fmt(ingredients.length)} مادهٔ اولیه ثبت‌شده`
              : `${fmt(ingredients.length)} registered ingredients`}
          </Badge>
          <Badge variant="mustard" className="font-body text-xs font-bold">
            {isFa
              ? `${fmt(matches.length)} دستور منطبق`
              : `${fmt(matches.length)} matching recipes`}
          </Badge>
        </div>
      </PageHero>

      <section className="mx-auto w-full max-w-6xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 md:py-8 2xl:max-w-[1280px]">
        {/* Popular one-click staples */}
        {popularIngredients.length > 0 && (
          <div className="rounded-base border-2 border-border bg-surface p-3.5 shadow-hard-xs sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
                <Sparkles className="size-4 text-brand-deep" aria-hidden />
                {t(ui, "popular_title")}
              </p>
              <span className="font-body text-xs text-ink-soft">
                {isFa ? "برای ترکیب سریع، چند مورد را تیک بزنید" : "Check multiple items to intersect recipes"}
              </span>
            </div>
            <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 pe-4 sm:flex-wrap sm:overflow-visible sm:pb-0 sm:pe-0">
              {popularIngredients.map(({ ingredient }) => {
                const active = selectedIngredientIds.includes(ingredient.id);
                const label = isFa ? ingredient.name_fa : ingredient.name_en;
                return (
                  <button
                    key={ingredient.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleMultiParam("ingredient", ingredient.id)}
                    className={cn(
                      "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-base border-2 px-2.5 py-1 font-body text-xs font-bold transition-colors",
                      active
                        ? "border-border bg-brand-deep text-surface"
                        : "border-border/50 bg-cream text-ink hover:border-border hover:bg-surface-dim",
                    )}
                  >
                    {active && <Check className="size-3.5 shrink-0" aria-hidden />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active ingredient & tag basket */}
        {hasSelections && (
          <div
            aria-label={t(ui, "basket_title")}
            className="flex flex-wrap items-center gap-2 rounded-base border-2 border-border bg-surface p-3 shadow-hard-xs"
          >
            <span className="font-body text-xs font-bold text-ink-soft">
              {t(ui, "basket_title")}:
            </span>
            {selectedIngredientIds.map((id) => {
              const ing = ingredientsById.get(id);
              const label = isFa ? ing?.name_fa ?? id : ing?.name_en ?? id;
              return (
                <Button
                  key={`sel-ing-${id}`}
                  type="button"
                  size="xs"
                  variant="mustard"
                  onClick={() => toggleMultiParam("ingredient", id)}
                  aria-label={`${isFa ? "حذف" : "Remove"} ${label}`}
                  className="gap-1 font-body text-xs font-bold"
                >
                  <Check className="size-3" aria-hidden />
                  <span>{label}</span>
                  <X className="size-3" aria-hidden />
                </Button>
              );
            })}
            {selectedTagSlugs.map((slug) => {
              const tag = tagsBySlug.get(slug);
              const label = tag ? (isFa ? tag.name_fa : tag.name_en) : slug;
              return (
                <Button
                  key={`sel-tag-${slug}`}
                  type="button"
                  size="xs"
                  variant="ink"
                  onClick={() => toggleMultiParam("tag", slug)}
                  aria-label={`${isFa ? "حذف" : "Remove"} #${label}`}
                  className="gap-1 font-body text-xs font-bold"
                >
                  <span>#{label}</span>
                  <X className="size-3" aria-hidden />
                </Button>
              );
            })}
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={clearAllSelections}
              className="ms-auto gap-1 font-body text-xs font-bold"
            >
              <X className="size-3.5" aria-hidden />
              {t(ui, "clear_all")}
            </Button>
          </div>
        )}

        {/* Main 2-column ingredient workbench */}
        <div className="grid grid-cols-1 min-w-0 items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Left sticky searchable ingredient checklist */}
          <Surface
            variant="raised"
            asChild
            className="w-full min-w-0 border-2 border-border bg-surface p-3.5 shadow-hard-sm sm:p-4 lg:sticky lg:top-[calc(var(--site-header-h)+1rem)]"
          >
            <aside aria-label={isFa ? "فهرست و انتخاب مواد اولیه" : "Ingredient checklist"} className="min-w-0 w-full">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <h2 className="font-display text-base font-bold text-ink">
                  {isFa ? "انتخاب مواد اولیه" : "Tick ingredients"}
                </h2>
                <div className="flex items-center gap-2">
                  <span className="font-body text-xs font-semibold text-ink-soft">
                    {isFa
                      ? `${fmt(facetedIngredients.length)} مورد`
                      : `${fmt(facetedIngredients.length)} items`}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={mobileChecklistOpen ? "ink" : "outline"}
                    aria-expanded={mobileChecklistOpen}
                    aria-controls="ingredient-checklist-panel"
                    onClick={() => setMobileChecklistOpen((open) => !open)}
                    className="h-9 min-h-9 px-2.5 font-body text-xs font-bold lg:hidden"
                  >
                    {mobileChecklistOpen
                      ? isFa ? "بستن" : "Hide"
                      : isFa ? "باز کردن" : "Browse"}
                  </Button>
                </div>
              </div>

              <div
                id="ingredient-checklist-panel"
                className={cn(mobileChecklistOpen ? "block" : "hidden lg:block")}
              >

              <div className="relative mt-3">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={ingredientQuery}
                  onChange={(event) => setIngredientQuery(event.target.value)}
                  placeholder={t(ui, "search_ph")}
                  aria-label={t(ui, "search_ph")}
                  className="h-10 border-2 border-border bg-cream ps-9 pe-8 font-body text-xs sm:text-sm"
                />
                {ingredientQuery && (
                  <button
                    type="button"
                    aria-label={isFa ? "پاک‌کردن جست‌وجو" : "Clear search"}
                    onClick={() => setIngredientQuery("")}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </div>

              {/* Ingredient category pills */}
              {availableTypes.length > 0 && (
                <div
                  role="group"
                  aria-label={isFa ? "دسته‌بندی مواد اولیه" : "Ingredient categories"}
                  className="mt-3 flex flex-wrap gap-1.5"
                >
                  <Button
                    type="button"
                    size="xs"
                    variant={typeFilter === "" ? "ink" : "outline"}
                    aria-pressed={typeFilter === ""}
                    onClick={() => setTypeFilter("")}
                    className="font-body text-[11px] font-bold"
                  >
                    {t(ui, "all_types")}
                  </Button>
                  {availableTypes.map((typeKey) => {
                    const active = typeFilter === typeKey;
                    return (
                      <Button
                        key={typeKey}
                        type="button"
                        size="xs"
                        variant={active ? "ink" : "outline"}
                        aria-pressed={active}
                        onClick={() => setTypeFilter(active ? "" : typeKey)}
                        className="font-body text-[11px] font-bold"
                      >
                        {isFa ? INGREDIENT_TYPE_LABELS[typeKey].fa : INGREDIENT_TYPE_LABELS[typeKey].en}
                      </Button>
                    );
                  })}
                </div>
              )}

              {/* Scrollable checklist */}
              <div
                role="group"
                aria-label={isFa ? "مواد اولیه قابل انتخاب" : "Selectable ingredients"}
                className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto pe-1 lg:max-h-[420px]"
              >
                {facetedIngredients.length === 0 ? (
                  <p className="py-6 text-center font-body text-xs text-ink-soft">
                    {isFa ? "مادهٔ اولیه‌ای با این جست‌وجو پیدا نشد." : "No matching ingredients."}
                  </p>
                ) : (
                  facetedIngredients.map(({ ingredient, compatibleCount, selected }) => {
                    const label = isFa ? ingredient.name_fa : ingredient.name_en;
                    const incompatible = !selected && selectedIngredientIds.length > 0 && compatibleCount === 0;
                    return (
                      <label
                        key={ingredient.id}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-2 rounded-base border-2 px-2.5 py-2 transition-colors",
                          selected
                            ? "border-border bg-mustard/25 text-ink"
                            : incompatible
                              ? "border-line/50 bg-cream/60 text-ink-soft opacity-55 hover:opacity-85"
                              : "border-line bg-cream text-ink hover:border-border hover:bg-surface-dim",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleMultiParam("ingredient", ingredient.id)}
                            className="size-4 shrink-0 cursor-pointer accent-brand-deep"
                          />
                          <span className="truncate font-body text-xs font-bold sm:text-sm">
                            {label}
                          </span>
                        </span>
                        <span
                          dir="ltr"
                          className={cn(
                            "shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-bold",
                            selected
                              ? "border-border bg-mustard text-ink-on-accent"
                              : "border-line bg-surface text-ink-soft",
                          )}
                        >
                          {fmt(compatibleCount)}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              </div>
            </aside>
          </Surface>

          {/* Right matching recipes column */}
          <div className="min-w-0 space-y-5">
            {/* Toolbar: mode + worlds */}
            <div className="space-y-3 rounded-base border-2 border-border bg-surface p-3.5 shadow-hard-xs sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink sm:text-xl">
                  <ChefHat className="size-5 text-brand-deep" aria-hidden />
                  <span>
                    {selectedIngredientIds.length > 0
                      ? isFa
                        ? `${fmt(matches.length)} دستور با ترکیب انتخابی`
                        : `${fmt(matches.length)} recipes with selected ingredients`
                      : isFa
                        ? `همهٔ دستورها (${fmt(matches.length)})`
                        : `All recipes (${fmt(matches.length)})`}
                  </span>
                </h2>

                {selectedIngredientIds.length >= 2 && (
                  <div
                    role="group"
                    aria-label={isFa ? "نحوهٔ تطابق مواد" : "Ingredient matching mode"}
                    className="flex flex-wrap gap-1.5"
                  >
                    <Button
                      type="button"
                      size="xs"
                      variant={modeParam === "all" ? "ink" : "outline"}
                      aria-pressed={modeParam === "all"}
                      onClick={() => setSingleParam("mode", "")}
                      className="font-body text-xs font-bold"
                    >
                      {t(ui, "mode_all")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant={modeParam === "any" ? "mustard" : "outline"}
                      aria-pressed={modeParam === "any"}
                      onClick={() => setSingleParam("mode", "any")}
                      className="font-body text-xs font-bold"
                    >
                      {t(ui, "mode_any")}
                    </Button>
                  </div>
                )}
              </div>

              <div
                role="group"
                aria-label={isFa ? "فیلتر بر اساس بخش" : "Filter by section"}
                className="no-scrollbar flex w-full max-w-full items-center gap-1.5 overflow-x-auto pb-1 pe-4 sm:pe-0"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={verticalParam === "" ? "ink" : "outline"}
                  aria-pressed={verticalParam === ""}
                  onClick={() => setSingleParam("vertical", "")}
                  className="h-9 min-h-9 shrink-0 font-body text-xs font-bold"
                >
                  {t(ui, "all_worlds")}
                </Button>
                {verticals.map((v) => {
                  const active = verticalParam === v.id;
                  return (
                    <Button
                      key={v.id}
                      type="button"
                      size="sm"
                      variant={active ? "ink" : "outline"}
                      aria-pressed={active}
                      onClick={() => setSingleParam("vertical", active ? "" : v.id)}
                      className="h-9 min-h-9 shrink-0 font-body text-xs font-bold"
                    >
                      {isFa ? v.name_fa : v.name_en}
                    </Button>
                  );
                })}
              </div>
            </div>

            {matches.length > 0 ? (
              <>
                <CatalogPagination pagination={pagination} sticky={false} />
                <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {pagination.items.map((entry) => (
                    <MatchRecipeTile
                      key={entry.recipe.slug}
                      entry={entry}
                      nutrition={nutritionIndex[entry.recipe.slug]}
                      isFa={isFa}
                      fmt={fmt}
                      showMatchMeta={selectedIngredientIds.length > 0}
                    />
                  ))}
                </div>
                <CatalogPagination pagination={pagination} showPageSize={false} sticky={false} />
              </>
            ) : (
              <div className="space-y-6">
                <Surface variant="dashed" className="p-6 text-center sm:p-10">
                  <p className="body-fa mx-auto max-w-[50ch] text-sm font-semibold leading-7 text-ink sm:text-base">
                    {selectedIngredientIds.length >= 2 && modeParam === "all"
                      ? t(ui, "empty_exact")
                      : isFa
                        ? "دستوری با فیلترهای فعلی پیدا نشد."
                        : "No recipes match your current selection."}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    {selectedIngredientIds.length >= 2 && modeParam === "all" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="mustard"
                        onClick={() => setSingleParam("mode", "any")}
                        className="font-body text-xs font-bold"
                      >
                        {t(ui, "mode_any")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={clearAllSelections}
                      className="font-body text-xs font-bold"
                    >
                      {t(ui, "clear_all")}
                    </Button>
                    <Button asChild size="sm" variant="ink">
                      <Link href="/recipes" className="font-body text-xs font-bold">
                        {isFa ? "مرور همهٔ دستورها" : "Browse all recipes"}
                      </Link>
                    </Button>
                  </div>
                </Surface>

                {closestMatches.length > 0 && (
                  <section aria-label={t(ui, "closest_title")} className="space-y-4">
                    <h3 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                      <span aria-hidden className="inline-block h-5 w-1.5 rounded-full bg-brand" />
                      {t(ui, "closest_title")}
                    </h3>
                    <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                      {closestMatches.map((entry) => (
                        <MatchRecipeTile
                          key={entry.recipe.slug}
                          entry={entry}
                          nutrition={nutritionIndex[entry.recipe.slug]}
                          isFa={isFa}
                          fmt={fmt}
                          showMatchMeta
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
