"use client";

/**
 * /recipes/:slug — RECIPE FAMILY page.
 * Hero + technical badges + SAVE key (favorites store) · editorial story ·
 * VARIATION formula cards (mono math via the data layer) · related articles.
 * Page-level metadata + Recipe JSON-LD are rendered server-side by
 * src/app/recipes/[slug]/page.tsx (R2 SSR migration).
 */

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CookingPot, ExternalLink, Eye, Heart, Utensils, Wrench } from "lucide-react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, formulaHydration, formulaTotalG, useContent } from "@/data/client";
import type { Formula } from "@/data/types";
import { UNITS, isUnitKey } from "@/lib/units";
import { getVerticalColor } from "@/lib/vertical-colors";
import { verticalPageHref } from "@/lib/vertical-routes";
import { formatCount, showViewCount } from "@/lib/creator-format";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { ImageFrame } from "@/components/retro/image-frame";
import { SpecBadge } from "@/components/retro/spec-badge";
import { RecipeRichContent } from "@/components/retro/recipe-rich-content";
import { ArticleCard } from "@/components/retro/article-card";
import { ProductCard } from "@/components/retro/product-card";
import { TagChip } from "@/components/retro/tag-chip";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { pixelBurst } from "@/lib/motion";
import { defaultGuidedMode, guidedModeHref, guidedModeLabel } from "@/lib/cook/guided-mode";
import { AuthorBadge } from "@/components/public/author-badge";
import { RecipeNutritionCard } from "@/components/recipe/recipe-nutrition";
import type { RecipeNutrition } from "@/lib/recipe-nutrition";
import { averageRecipeDurationLabel, formatRecipeDifficultyRange } from "@/lib/recipe-family-summary";
import { localizeDigits } from "@/lib/design/numbers";
import { effectiveServings } from "@/lib/recipe-portions";

/** one mono row of the variation formula card */
function SpecRow({ label, value, valueDir = "ltr" }: { label: string; value: string; valueDir?: "rtl" | "ltr" }) {
  const { isFa } = useLanguage();
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-line py-1.5 last:border-b-0">
      <span className={cn("min-w-0 text-ink-soft", isFa ? "text-xs" : "font-mono text-[10px] uppercase tracking-widest")}>{label}</span>
      <span dir={valueDir} className={cn("min-w-0 break-words text-xs font-bold text-ink", isFa ? "" : "font-mono")}>
        {value}
      </span>
    </div>
  );
}

/**
 * UNIFIED QUANTITY MODEL — bilingual unit label: FA from the UNITS
 * registry, EN = the key itself (matches the admin builder styling).
 */
function unitLabel(unit: string | undefined, isFa: boolean): string {
  const key = unit ?? "g";
  return isFa && isUnitKey(key) ? UNITS[key].fa : key;
}

/**
 * UQM — Σ weight of the mass-convertible rows (standard mode only;
 * part/piece/pct rows are not mass-convertible and don't count).
 * NEVER called for baker's-mode formulas (their values are percentages).
 */
function modeWeightG(formula: Formula): number {
  return formula.items.reduce((sum, item) => {
    const key = item.unit ?? "g";
    const per = isUnitKey(key) ? UNITS[key].toGrams : 1;
    return per !== null ? sum + item.bakers_pct * per : sum;
  }, 0);
}

export function RecipeFamilyScreen({
  slug,
  computedNutrition,
  viewCount,
}: {
  slug: string;
  /** UI5 — SSR-computed calories for the default variation (absent when unknown) */
  computedNutrition?: RecipeNutrition;
  /** I4 — influencer-authored view count (absent/0 ⇒ nothing rendered) */
  viewCount?: number | null;
}) {
  const { formulaSalt, getIngredient, getRecipeBySlug, getRelatedArticles, getRelatedProductsForRecipe, getVertical } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.family as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const home = UI.home as Record<string, string>;
  const difficulty = UI.difficulty as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const { isFavorite, toggleFavorite } = useFavorites();
  const { toast } = useToast();

  const recipe = getRecipeBySlug(slug);
  const showFormulaCalculator = recipe?.show_formula_calculator !== false;
  const vertical = recipe ? getVertical(recipe.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* live tab title — flips with the language toggle (server metadata stays FA) */
  useEffect(() => {
    const r = getRecipeBySlug(slug);
    setLiveTabTitle(r ? { fa: r.title_fa, en: r.title_en } : null);
    return () => setLiveTabTitle(null);
  }, [slug, getRecipeBySlug]);


  /* ---------------- not found: CRUMB state ---------------- */
  if (!recipe) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{t(ui, "not_found")}</h1>
        <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_RECIPE</p>
        <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
          <Link href="/recipes">{t(ui, "back_all")}</Link>
        </RetroButton>
      </div>
    );
  }

  const saved = isFavorite(recipe.slug);
  const averageTime = averageRecipeDurationLabel(recipe, isFa);
  const difficultyRange = formatRecipeDifficultyRange(recipe, (level) => t(difficulty, level));

  function onSave(el?: HTMLButtonElement) {
    const adding = !saved;
    toggleFavorite(recipe!.slug);
    /* signature interaction: CRUMB pixel burst on ADD only (R6 STEP B) */
    if (adding) void pixelBurst(el ?? null);
    toast({ description: isFa ? (saved ? favs.removed_fa : favs.added_fa) : saved ? favs.removed_en : favs.added_en });
  }

  return (
    <div className="flex flex-1 flex-col" {...color.data}>
      <Breadcrumbs
        items={[
          { label: isFa ? recipesUi.title_fa : recipesUi.title_en, to: "/recipes" },
          { label: isFa ? recipe.title_fa : recipe.title_en },
        ]}
      />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto grid w-full max-w-6xl items-start gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 md:py-14">
          <div>
            
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
                  color.chip,
                )}
              >
                {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {recipe.category}
              </span>
            </div>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl">
              {isFa ? recipe.title_fa : recipe.title_en}
            </h1>

            {/* C1 — author attribution (absent when unattributed) */}
            {recipe.author && <AuthorBadge author={recipe.author} />}

            {/* I4 — influencer-authored view count (never 0, never for BYTE recipes) */}
            {showViewCount(viewCount) && (
              <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-soft">
                <Eye className="h-3.5 w-3.5" aria-hidden /> {formatCount(viewCount)} views
              </p>
            )}
            <p className="body-fa mt-4 max-w-[60ch] text-start text-ink-soft">
              {isFa ? recipe.description_fa : recipe.description_en}
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              <SpecBadge label={isFa ? "میانگین زمان" : "AVG. TIME"} value={averageTime} />
              <SpecBadge label={isFa ? "درجهٔ سختی" : t(home, "difficulty_label")} value={difficultyRange} />
              <SpecBadge
                label={t(home, "variations_label")}
                value={String(recipe.variations.length).padStart(2, "0")}
              />
            </div>

            {/* UI5 — computed calories (server-computed; present in SSR HTML) */}
            {(recipe.secondary_verticals ?? []).map((id) => <Link key={id} href={verticalPageHref(id)} className="mt-3 inline-flex min-h-11 items-center border-2 border-line px-3 py-2 text-sm me-2">{isFa ? "مرتبط با: " : "Also in: "}{getVertical(id) ? (isFa ? getVertical(id)!.name_fa : getVertical(id)!.name_en) : id}</Link>)}
            {computedNutrition && <div>
              <p className="mt-4 text-xs leading-6 text-ink-soft">{isFa ? "اطلاعات تغذیه‌ای روایت: " : "Nutrition for variation: "}{isFa ? recipe.variations[0]?.name_fa : recipe.variations[0]?.name_en}</p>
              <RecipeNutritionCard nutrition={computedNutrition} lang={isFa ? "fa" : "en"} />
            </div>}

            {/* tag chips → /tags/:slug aggregate pages */}
            {recipe.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {recipe.tags.map((tag) => (
                  <TagChip key={tag} slug={tag} />
                ))}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <RetroButton
                tone={saved ? "mustard" : "secondary"}
                onClick={(e) => onSave(e.currentTarget)}
                aria-pressed={saved}
                aria-label={t(ui, "save_aria")}
                className="font-mono text-xs"
              >
                <Heart className={cn("h-4 w-4", saved && "fill-current")} aria-hidden />
                {saved ? t(ui, "saved") : t(ui, "save")}
              </RetroButton>
            </div>
          </div>

          {/* D1 — placeholder/"Z" logo never renders publicly: tinted panel */}
          {isPlaceholderImage(recipe.image) ? (
            <div
              {...color.data}
              className="flex aspect-[4/3] w-full items-center justify-center border-2 border-ink bg-[var(--vertical-muted)] shadow-hard-lg"
            >
              <Utensils aria-hidden className="h-16 w-16 text-[var(--vertical-primary)]" />
            </div>
          ) : (
            <ImageFrame
              src={recipe.image}
              alt={isFa ? recipe.title_fa : recipe.title_en}
              aspect="aspect-[4/3]"
              className="shadow-hard-lg hover-lift-lg"
            />
          )}
        </div>
      </section>

      {/* ---------------- story ---------------- */}
      <section aria-label={t(ui, "story_title")} className="border-b-2 border-ink bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.story_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{t(ui, "story_title")}</h2>
          <div className="mt-6 grid gap-8 md:grid-cols-[1fr_220px]">
            <div className="max-w-[70ch] space-y-5">
              {(isFa ? recipe.story_fa : recipe.story_en).map((paragraph, i) => (
                <p
                  key={i}
                  className={cn("body-fa text-ink-soft", i === 0 && "body-fa-lg text-ink")}
                >
                  {paragraph}
                </p>
              ))}
            </div>
            {/* spec side panel */}
            <aside dir={isFa ? "rtl" : "ltr"} aria-label={isFa ? "مشخصات دستور" : "Recipe details"} className="h-fit min-w-0 border-2 border-ink bg-cream p-4 text-start shadow-hard md:sticky md:top-24">
              <div className="space-y-1.5">
                <SpecRow
                  label={isFa ? "میانگین زمان" : "Average time"}
                  value={averageTime}
                  valueDir={isFa ? "rtl" : "ltr"}
                />
                <SpecRow label={isFa ? "تعداد روایت‌ها" : "Variations"} value={localizeDigits(String(recipe.variations.length), isFa ? "fa" : "en")} />
                {showFormulaCalculator && <>
                  <SpecRow
                    label={isFa ? "مقدار خروجی" : "Yield"}
                    valueDir={isFa ? "rtl" : "ltr"}
                    value={localizeDigits(recipe.variations[0]
                      ? isFa
                        ? `${recipe.variations[0].formula.target.pieces} ${recipe.vertical === "bakery" ? "چانهٔ" : "قطعهٔ"} ${recipe.variations[0].formula.target.weight_per_piece_g} گرمی`
                        : `${recipe.variations[0].formula.target.pieces} × ${recipe.variations[0].formula.target.weight_per_piece_g} g`
                      : "—", isFa ? "fa" : "en")}
                  />
                  {/* UQM — mode-aware summary row for the first variation */}
                  {recipe.variations[0]?.measure_mode === "standard" ? (
                    <SpecRow
                      label={isFa ? "مجموع" : "Σ WEIGHT"}
                      valueDir={isFa ? "rtl" : "ltr"}
                      value={localizeDigits(`${Math.round(modeWeightG(recipe.variations[0].formula))} ${isFa ? "گرم" : "g"}`, isFa ? "fa" : "en")}
                    />
                  ) : recipe.variations[0]?.measure_mode === "ratio" ? (
                    <SpecRow label={isFa ? "نسبت" : "RATIO"} value={recipe.variations[0].ratio_label ?? "—"} />
                  ) : (
                    <SpecRow
                      label={isFa ? "درصد آب خمیر" : "Hydration"}
                      value={
                        recipe.variations[0]
                          ? localizeDigits(`${formulaHydration(recipe.variations[0].formula).toFixed(0)}${isFa ? "٪" : "%"}`, isFa ? "fa" : "en")
                          : "—"
                      }
                    />
                  )}
                </>}
              </div>
              <p className={cn("mt-3 break-words border-t-2 border-line pt-3 text-xs leading-6 text-ink-soft", !isFa && "font-mono")}>
                {t(ui, "source_label")}: <bdi dir="auto">{recipe.variations[0]?.source}</bdi>
              </p>
            </aside>
          </div>
        </div>
      </section>

      {/* ---------------- T1 rich content (each section hides when empty) ---------------- */}
      {(recipe.rest_min != null ||
        recipe.video_url ||
        recipe.why_works_fa ||
        recipe.why_works_en ||
        recipe.safety_fa ||
        recipe.safety_en ||
        recipe.care ||
        (recipe.schedule && recipe.schedule.length > 0) ||
        (recipe.faq && recipe.faq.length > 0)) && (
        <section aria-label="rich content" className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            <RecipeRichContent recipe={recipe} />
          </div>
        </section>
      )}

      {/* ---------------- variations ---------------- */}
      <section aria-label={t(ui, "vars_title")} data-reveal className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.vars_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{t(ui, "vars_title")}</h2>
          <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(ui, "vars_sub")}</p>

          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {recipe.variations.map((variation, index) => {
              const hydration = formulaHydration(variation.formula);
              const salt = formulaSalt(variation.formula);
              const totalG = formulaTotalG(variation.formula);
              const fermentLabel =
                variation.fermentation.type === "cold"
                  ? t(ui, "ferment_cold")
                  : variation.fermentation.type === "room"
                    ? t(ui, "ferment_room")
                    : variation.fermentation.type.toUpperCase();
              return (
                <article
                  key={variation.slug}
                  className="group flex min-w-0 flex-col surface-raised p-5 hover-lift"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      dir="ltr"
                      className="font-display text-3xl font-bold text-line transition-colors group-hover:text-mustard"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={cn(
                        "border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
                        variation.fermentation.type === "cold" ? "bg-leaf-deep text-surface" : "bg-mustard text-ink-on-accent",
                      )}
                    >
                      {fermentLabel}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold leading-snug">
                    {isFa ? variation.name_fa : variation.name_en}
                  </h3>

                  {/* formula card — mono because numbers must be precise.
                      UQM: mode-aware — bakers keeps the % summary, standard
                      shows the ingredient list with bilingual units, ratio
                      shows parts + the ratio label badge. */}
                  {showFormulaCalculator && <div className="mt-4 border-2 border-ink bg-cream px-3 py-2">
                    {variation.measure_mode === "standard" || variation.measure_mode === "ratio" ? (
                      <>
                        <SpecRow
                          label={t(ui, "spec_target")}
                          value={`${variation.formula.target.pieces}×${variation.formula.target.weight_per_piece_g}G`}
                        />
                        {variation.measure_mode === "standard" ? (
                          <SpecRow
                            label={isFa ? "مجموع" : "Σ WEIGHT"}
                            value={`${Math.round(modeWeightG(variation.formula))}G`}
                          />
                        ) : (
                          variation.ratio_label && (
                            <div className="flex items-center justify-between gap-3 border-b border-dashed border-line py-1.5">
                              <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                                {isFa ? "نسبت" : "RATIO"}
                              </span>
                              <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase">
                                {variation.ratio_label}
                              </span>
                            </div>
                          )
                        )}
                        <div className="mt-2 space-y-1">
                          {variation.formula.items.map((item) => {
                            const ingredient = getIngredient(item.ingredient);
                            return (
                              <div key={item.ingredient} className="flex items-baseline justify-between gap-2">
                                <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
                                  {ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient}
                                </span>
                                <span dir="ltr" className="shrink-0 font-mono text-[11px] font-bold">
                                  {item.bakers_pct}{" "}
                                  <span className="font-normal text-ink-soft">
                                    {unitLabel(item.unit, isFa)}
                                  </span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <SpecRow
                          label={t(ui, "spec_ferment")}
                          value={`${variation.fermentation.time_h}H @ ${variation.fermentation.temp_c}°C`}
                        />
                      </>
                    ) : (
                      <>
                        <SpecRow
                          label={t(ui, "spec_target")}
                          value={`${variation.formula.target.pieces}×${variation.formula.target.weight_per_piece_g}G = ${totalG}G`}
                        />
                        <SpecRow label={t(ui, "spec_hyd")} value={`${hydration.toFixed(1)}%`} />
                        <SpecRow label={t(ui, "spec_salt")} value={`${salt.toFixed(1)}%`} />
                        <SpecRow
                          label={t(ui, "spec_ferment")}
                          value={`${variation.fermentation.time_h}H @ ${variation.fermentation.temp_c}°C`}
                        />
                      </>
                    )}
                  </div>}

                  {effectiveServings(variation, recipe) && <p className="mt-3 text-sm leading-6">{isFa ? `${effectiveServings(variation, recipe)!.toLocaleString("fa-IR")} سروینگ` : `${effectiveServings(variation, recipe)} servings`}</p>}
                  <div className="mt-auto flex flex-col items-stretch gap-2 pt-5 sm:flex-row sm:flex-wrap sm:items-center">
                    <RetroButton asChild tone="primary" className="font-mono text-[11px]">
                      <Link href={`/recipes/${recipe.slug}/${variation.slug}`}>
                        {t(ui, "see_variation")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </RetroButton>
                    <RetroButton asChild tone="secondary" className="font-mono text-[10px]">
                      <Link href={guidedModeHref(recipe.slug, variation.slug, defaultGuidedMode(recipe.vertical))}>
                        <CookingPot className="h-4 w-4" aria-hidden />
                        {guidedModeLabel(defaultGuidedMode(recipe.vertical), isFa)}
                      </Link>
                    </RetroButton>
                    <span className="truncate font-mono text-[10px] text-ink-soft sm:ms-auto sm:max-w-[45%]" title={variation.source}>
                      {variation.source}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- equipment (PHASE 1.3) ---------------- */}
      {recipe.equipment && recipe.equipment.length > 0 && (
        <section aria-label={isFa ? "تجهیزات لازم" : "Equipment"} className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {isFa ? "تجهیزات لازم" : "Equipment"}
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recipe.equipment.map((item, i) => {
                const shell =
                  "flex items-center gap-3 border-2 border-ink bg-surface p-3 shadow-hard-sm hover-lift";
                const body = (
                  <>
                    <span
                      aria-hidden
                      className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink bg-surface-dim"
                    >
                      <Wrench className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 font-display text-base font-bold leading-snug">
                      {item.name}
                    </span>
                    {item.link && (
                      <ExternalLink className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden />
                    )}
                  </>
                );
                return item.link ? (
                  <a
                    key={`${item.name}-${i}`}
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={shell}
                  >
                    {body}
                  </a>
                ) : (
                  <div key={`${item.name}-${i}`} className={shell}>
                    {body}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- nutrition (PHASE 1.3) ---------------- */}
      {recipe.nutrition && recipe.nutrition.length > 0 && !(computedNutrition && computedNutrition.coverage.covered > 0) && (
        <section aria-label={isFa ? "ارزش‌های تغذیه‌ای" : "Nutrition"} className="border-b-2 border-ink bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {isFa ? "ارزش‌های تغذیه‌ای" : "Nutrition"}
            </h2>
            {typeof recipe.servings === "number" && (
              <p dir="ltr" className="mt-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                YIELD: {String(recipe.servings).padStart(2, "0")} SERVINGS
              </p>
            )}
            <div className="mt-8 overflow-x-auto border-2 border-ink bg-cream shadow-hard">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-ink text-cream">
                    <th scope="col" className="px-4 py-2.5 text-start font-mono text-[10px] font-bold uppercase tracking-widest">
                      {isFa ? "ماده" : "Nutrient"}
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-start font-mono text-[10px] font-bold uppercase tracking-widest">
                      {isFa ? "مقدار" : "Amount"}
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-start font-mono text-[10px] font-bold uppercase tracking-widest">
                      {"%DV"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recipe.nutrition.map((row, i) => (
                    <tr key={`${row.label}-${i}`} className="border-t-2 border-line">
                      <td className="px-4 py-2.5 text-sm font-semibold">{row.label}</td>
                      <td dir="ltr" className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-bold">
                        {[row.amount, row.unit].filter(Boolean).join(" ")}
                      </td>
                      <td dir="ltr" className="px-4 py-2.5 font-mono text-xs text-ink-soft">
                        {row.daily_value ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ---------------- pro tips (PHASE 1.3) ---------------- */}
      {recipe.tips && recipe.tips.length > 0 && (
        <section aria-label={isFa ? "نکته‌های سرآشپز" : "Pro Tips"} className="border-b-2 border-ink bg-surface-dim">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {isFa ? "نکته‌های سرآشپز" : "Pro Tips"}
            </h2>
            <div className="mt-8 space-y-4">
              {recipe.tips.map((tip, i) => {
                const text = isFa ? tip.text_fa || tip.text_en : tip.text_en || tip.text_fa;
                if (!text) return null;
                return tip.is_pro_tip ? (
                  <div
                    key={`tip-${i}`}
                    className="border-2 border-dashed border-ink bg-surface p-5"
                  >
                    <span className="inline-block border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-on-accent">
                      PRO TIP
                    </span>
                    <p className="mt-3 leading-8 text-ink">{text}</p>
                  </div>
                ) : (
                  <div key={`tip-${i}`} className="border-2 border-line bg-surface p-5">
                    <p className="leading-8 text-ink-soft">{text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- related pantry products (bidirectional mirror) ---------------- */}
      {getRelatedProductsForRecipe(recipe).length > 0 && (
        <section
          aria-label={t(ui, "related_products_title")}
          className="border-b-2 border-ink bg-surface"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.related_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "related_products_title")}
            </h2>
            <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">
              {isFa
                ? "ابزار و لوازمی که برای این دستور در قفسه‌ی بایت پیشنهاد شده‌اند."
                : "Tools and pantry hardware picked for this recipe — straight from THE PANTRY."}
            </p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {getRelatedProductsForRecipe(recipe).map((product) => (
                <ProductCard key={product.slug} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- related articles ---------------- */}
      {getRelatedArticles(recipe).length > 0 && (
        <section aria-label={t(ui, "related_title")} className="bg-cream">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.related_kicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "related_title")}
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {getRelatedArticles(recipe).map((article) => (
                <ArticleCard key={article.slug} article={article} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
