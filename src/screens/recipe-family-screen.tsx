"use client";

/**
 * /recipes/:slug — RECIPE FAMILY page.
 * Hero + technical badges + SAVE key (favorites store) · editorial story ·
 * VARIATION formula cards (mono math via the data layer) · related articles.
 * Page-level metadata + Recipe JSON-LD are rendered server-side by
 * src/app/recipes/[slug]/page.tsx (R2 SSR migration).
 */

import { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Clock3, Coffee, CookingPot, ExternalLink, Eye, GlassWater, Heart, ListVideo, Wheat, Wrench, Youtube } from "lucide-react";
import { safeExternalUrl } from "@/lib/safe-external-url";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { logContentRead } from "@/lib/kitchen-activity";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, formulaHydration, formulaTotalG, useContent } from "@/data/client";
import type { Formula, Ingredient } from "@/data/types";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { UNITS, isUnitKey } from "@/lib/units";
import { getVerticalColor } from "@/lib/vertical-colors";
import { verticalPageHref } from "@/lib/vertical-routes";
import { formatCount, showViewCount } from "@/lib/creator-format";
import { resolveFoodImage } from "@/lib/fallback-food-image";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { ImageFrame } from "@/components/retro/image-frame";
import { SpecBadge } from "@/components/retro/spec-badge";
import { TagChip } from "@/components/retro/tag-chip";
import { VariationFibonacciGallery } from "@/components/recipe/variation-fibonacci-gallery";
import { RecipeSocialBar } from "@/components/recipe/recipe-social-bar";

const RecipeRichContent = dynamic(() =>
  import("@/components/retro/recipe-rich-content").then((m) => m.RecipeRichContent),
);
const RecipeRelatedSections = dynamic(() =>
  import("@/components/recipe/recipe-related-sections").then((m) => m.RecipeRelatedSections),
);
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { toPersianDigits } from "@/lib/design/numbers";
import { AccessPaywall } from "@/components/club/access-paywall";
import { guidedModeHref, guidedModeLabel, resolveRecipeGuidedMode, type GuidedMode } from "@/lib/cook/guided-mode";
import { FamilyNutritionCard, HealthCalorieLockedCard, VariationCalorieBadge } from "@/components/recipe/recipe-nutrition";
import type { RecipeCalorieGate } from "@/lib/nutrition-policy-shared";
import type { RecipeFamilyNutrition } from "@/lib/recipe-nutrition";
import { averageRecipeDurationLabel, formatRecipeDifficultyRange } from "@/lib/recipe-family-summary";
import { localizeDigits } from "@/lib/design/numbers";
import { effectiveServings } from "@/lib/recipe-portions";
import { formulaWeightGrams } from "@/lib/recipe-measures";
import { pixelBurst } from "@/lib/motion";

function GuidedModeIcon({ mode }: { mode: GuidedMode }) {
  if (mode === "bake") return <Wheat className="h-4 w-4" aria-hidden />;
  if (mode === "brew") return <Coffee className="h-4 w-4" aria-hidden />;
  if (mode === "mix") return <GlassWater className="h-4 w-4" aria-hidden />;
  return <CookingPot className="h-4 w-4" aria-hidden />;
}

/** one mono row of the variation formula card */
function SpecRow({ label, value, valueDir = "ltr" }: { label: string; value: string; valueDir?: "rtl" | "ltr" }) {
  const { isFa } = useLanguage();
  return (
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-dashed border-line py-1.5 last:border-b-0">
      <span className={cn("min-w-0 break-words text-ink-soft", isFa ? "text-xs" : "font-mono text-[10px] uppercase tracking-widest")}>{label}</span>
      <span dir={valueDir} className={cn("min-w-0 max-w-full break-words text-end text-xs font-bold text-ink", isFa ? "" : "font-mono")}>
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
function modeWeightG(formula: Formula, getIngredient: (id: string) => Ingredient | undefined): number | null {
  return formulaWeightGrams(formula, getIngredient);
}

export function RecipeFamilyScreen({
  slug,
  computedNutrition,
  calorieGate,
  viewCount,
  memberPlaylists = [],
  initialCookCount = 0,
  initialRatingAverage = 0,
  initialRatingCount = 0,
}: {
  slug: string;
  /** Per-serving range across variations, plus each accessible variation. */
  computedNutrition?: RecipeFamilyNutrition;
  calorieGate?: RecipeCalorieGate;
  /** I4 — influencer-authored view count (absent/0 ⇒ nothing rendered) */
  viewCount?: number | null;
  memberPlaylists?: PublicPlaylistSummary[];
  initialCookCount?: number;
  initialRatingAverage?: number;
  initialRatingCount?: number;
}) {
  const { formulaSalt, getIngredient, getRecipeBySlug, getVertical } = useContent();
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
    if (r) {
      logContentRead({
        kind: "recipe",
        slug: r.slug,
        titleFa: r.title_fa,
        titleEn: r.title_en,
      });
    }
    return () => setLiveTabTitle(null);
  }, [slug, getRecipeBySlug]);


  /* ---------------- not found: CRUMB state ---------------- */
  if (!recipe) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{t(ui, "not_found")}</h1>
        <Button asChild className="mt-8 text-xs">
          <Link href="/recipes">{t(ui, "back_all")}</Link>
        </Button>
      </div>
    );
  }

  const saved = isFavorite(recipe.slug);
  const storyParagraphs = isFa
    ? (recipe.story_fa.length ? recipe.story_fa : recipe.story_en)
    : (recipe.story_en.length ? recipe.story_en : recipe.story_fa);
  const averageTime = averageRecipeDurationLabel(recipe, isFa);
  const difficultyRange = formatRecipeDifficultyRange(recipe, (level) => t(difficulty, level));
  const primaryVariation = recipe.variations.find((v) => !v.content_locked) ?? recipe.variations[0];

  function onSave(anchor: HTMLElement) {
    if (!saved) void pixelBurst(anchor);
    toggleFavorite(recipe!.slug);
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
      <section className="border-b-2 border-border bg-[color-mix(in_srgb,var(--vertical-primary)_5%,var(--color-cream))]">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8 md:py-11">
          <div className="grid items-start gap-6 md:grid-cols-2 md:gap-10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn("gap-1.5", color.chip)}>
                {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
              </Badge>
              {recipe.category && (!isFa || /[\u0600-\u06FF]/.test(recipe.category)) && (
                <span
                  className={cn(
                    "text-ink-soft",
                    isFa ? "font-body text-xs font-medium" : "font-mono text-[10px] uppercase tracking-widest",
                  )}
                >
                  {recipe.category}
                </span>
              )}
            </div>
            <h1 className="mt-3 break-words [overflow-wrap:anywhere] font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-[2.6rem]">
              {isFa ? recipe.title_fa : recipe.title_en}
            </h1>

            {/* I4 — influencer-authored view count (never 0, never for BYTE recipes) */}
            {showViewCount(viewCount) && (
              <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-soft">
                <Eye className="h-3.5 w-3.5" aria-hidden />{" "}
                {isFa ? `${formatCount(viewCount)} بازدید` : `${formatCount(viewCount)} views`}
              </p>
            )}
            {(isFa ? recipe.description_fa : recipe.description_en) && (
              <div className="mt-4 max-w-[58ch] border-s-2 border-[var(--vertical-primary)]/45 ps-3.5">
                <p className="body-fa text-start text-sm leading-7 text-ink-soft">
                  {isFa ? recipe.description_fa : recipe.description_en}
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <SpecBadge label={isFa ? "میانگین زمان" : "AVG. TIME"} value={averageTime} />
              <SpecBadge label={isFa ? "درجهٔ سختی" : t(home, "difficulty_label")} value={difficultyRange} />
              <SpecBadge
                label={t(home, "variations_label")}
                value={isFa ? toPersianDigits(String(recipe.variations.length)) : String(recipe.variations.length).padStart(2, "0")}
              />
            </div>

            {(recipe.secondary_verticals ?? []).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(recipe.secondary_verticals ?? []).map((id) => (
                  <Link
                    key={id}
                    href={verticalPageHref(id)}
                    className="inline-flex min-h-10 items-center rounded-base border border-line bg-secondary-background px-3 py-1.5 text-xs font-semibold hover:border-border"
                  >
                    {isFa ? "مرتبط با: " : "Also in: "}
                    {getVertical(id) ? (isFa ? getVertical(id)!.name_fa : getVertical(id)!.name_en) : id}
                  </Link>
                ))}
              </div>
            )}

            {/* tag chips → /tags/:slug aggregate pages */}
            {recipe.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {recipe.tags.map((tag) => (
                  <TagChip key={tag} slug={tag} />
                ))}
              </div>
            )}

            {memberPlaylists.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {memberPlaylists.map((pl) => (
                  <Link
                    key={pl.id}
                    href={`/playlists/${pl.slug}`}
                    className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-base border border-border bg-mustard/20 px-2.5 py-1 text-xs font-semibold text-ink break-words transition-colors hover:bg-mustard hover:text-ink-on-accent"
                  >
                    <ListVideo className="size-3.5 text-brand-deep" aria-hidden />
                    {isFa ? `در مجموعهٔ: ${pl.titleFa}` : `In collection: ${pl.titleEn}`}
                  </Link>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              {!recipe.content_locked && primaryVariation && !primaryVariation.content_locked && (() => {
                const primaryMode = resolveRecipeGuidedMode(recipe, primaryVariation);
                return (
                  <Button asChild className="text-xs">
                    <Link href={guidedModeHref(recipe.slug, primaryVariation.slug, primaryMode)}>
                      <GuidedModeIcon mode={primaryMode} />
                      {guidedModeLabel(primaryMode, isFa)}
                    </Link>
                  </Button>
                );
              })()}
              {recipe.variations.length > 0 && primaryVariation && (
                <Button asChild variant="outline" className="text-xs">
                  <Link href={recipe.variations.length === 1 ? `/recipes/${recipe.slug}/${primaryVariation.slug}` : "#variations"}>
                    {t(ui, recipe.variations.length === 1 ? "see_variation" : "jump_variations")}
                    <Arrow className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </Button>
              )}
              <Button
                variant={saved ? "mustard" : "outline"}
                onClick={(event) => onSave(event.currentTarget)}
                aria-pressed={saved}
                aria-label={t(ui, "save_aria")}
                className="text-xs"
              >
                <Heart className={cn("h-4 w-4", saved && "fill-current")} aria-hidden />
                {saved ? t(ui, "saved") : t(ui, "save")}
              </Button>
            </div>
            {!recipe.content_locked && primaryVariation && (
              <RecipeSocialBar
                recipeSlug={recipe.slug}
                variationSlug={primaryVariation.slug}
                titleFa={recipe.title_fa}
                titleEn={recipe.title_en}
                variationFa={primaryVariation.name_fa}
                variationEn={primaryVariation.name_en}
                vertical={recipe.vertical}
                initialCookCount={initialCookCount}
                initialRatingAverage={initialRatingAverage}
                initialRatingCount={initialRatingCount}
              />
            )}
          </div>

          {/* D1 — placeholder/"Z" logo never renders publicly; show Fibonacci mosaic when multiple variations exist */}
          <div {...color.data} className="min-w-0">
            {recipe.variations.length > 1 ? (
              <VariationFibonacciGallery recipe={recipe} isFa={isFa} priority />
            ) : (
              <ImageFrame
                src={resolveFoodImage(recipe.image, {
                  verticalId: recipe.vertical,
                  kind: "recipe",
                  slug: recipe.slug,
                })}
                alt={isFa ? recipe.title_fa : recipe.title_en}
                aspect="aspect-[4/3]"
                sizes="(max-width: 768px) 100vw, 50vw"
                priority
                className="shadow-hard-lg hover-lift-lg"
              />
            )}
            {/* UI5 — computed calories (Health-only, server-computed & Pro-gated) */}
            {!recipe.content_locked && (
              computedNutrition ? (
                <FamilyNutritionCard
                  summary={computedNutrition.summary}
                  lang={isFa ? "fa" : "en"}
                  verticalColor={vertical?.color ?? "leaf"}
                />
              ) : calorieGate === "locked-pro" ? (
                <HealthCalorieLockedCard lang={isFa ? "fa" : "en"} compact />
              ) : null
            )}
          </div>
          </div>

          {!recipe.content_locked && storyParagraphs.length > 0 && (
            <article
              aria-label={t(ui, "story_title")}
              className="mt-8 rounded-base border-2 border-border border-s-4 border-s-brand bg-surface p-5 shadow-hard sm:p-7"
            >
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <BookOpen className="size-4 shrink-0 text-brand-deep" aria-hidden />
                <h2 className="font-display text-lg font-extrabold text-ink sm:text-xl">
                  {t(ui, "story_title")}
                </h2>
              </div>
              <div dir={isFa ? "rtl" : "ltr"} className="mt-4 max-w-[78ch] space-y-3">
                {storyParagraphs.map((paragraph, i) => (
                  <p key={i} className={cn("body-fa leading-8 text-ink-soft", i === 0 && "body-fa-lg font-medium text-ink")}>
                    {paragraph}
                  </p>
                ))}
              </div>
            </article>
          )}
        </div>
      </section>

      {recipe.content_locked && <section className="border-b-2 border-border bg-cream px-4 py-10 sm:px-6">
        <AccessPaywall
          level={recipe.access_level ?? "club"}
          isFa={isFa}
          fromSlug={recipe.slug}
          summary={recipe.locked_summary}
        />
      </section>}

      {/* ---------------- variations ---------------- */}
      <PageSection tone="dim" reveal ariaLabel={t(ui, "vars_title")}>
          <SectionHeader kicker={ui.vars_kicker} title={t(ui, "vars_title")} />
          <div id="variations" className="scroll-mt-24 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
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
              const hasFermentationDetails =
                variation.fermentation.type !== "none" &&
                Boolean(variation.fermentation.type?.trim()) &&
                (variation.fermentation.time_h > 0 || variation.fermentation.temp_c > 0);
              const openSteps = variation.steps.filter((s) => !s.locked);
              const timedSteps = openSteps.filter(
                (s) => (s.duration_seconds ?? 0) > 0 || (s.timer_min ?? 0) > 0,
              ).length;
              const hasVideo = Boolean(safeExternalUrl(variation.video_url));
              const variationProStory =
                isFa
                  ? variation.pro_notes?.fa?.trim() || variation.pro_notes?.en?.trim()
                  : variation.pro_notes?.en?.trim() || variation.pro_notes?.fa?.trim();
              const variationLeadStory =
                variationProStory ||
                storyParagraphs[index] ||
                storyParagraphs[0] ||
                (isFa
                  ? `نسخهٔ «${variation.name_fa}» برگرفته از ${variation.source || "بایت"} با تمرکز بر دقت اندازهٔ مواد و بافت استاندارد.`
                  : `${variation.name_en}, curated from ${variation.source || "BYTE"} for reliable texture and repeatable results.`);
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
                    {hasFermentationDetails && <Badge
                      variant={variation.fermentation.type === "cold" ? "solidLeaf" : "mustard"}
                    >
                      {fermentLabel}
                    </Badge>}
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold leading-snug">
                    {isFa ? variation.name_fa : variation.name_en}
                  </h3>
                  {!variation.content_locked && variationLeadStory && (
                    <div className="mt-3 rounded-base border border-line border-s-2 border-s-[var(--vertical-primary)] bg-cream/70 px-3 py-2.5">
                      <p className="font-body text-[11px] font-bold text-brand-deep">
                        {isFa ? "معرفی این نسخه" : "Variation overview"}
                      </p>
                      <p className="body-fa mt-1 line-clamp-3 text-xs leading-6 text-ink-soft">
                        {variationLeadStory}
                      </p>
                    </div>
                  )}

                  {/* formula card — mono because numbers must be precise.
                      UQM: mode-aware — bakers keeps the % summary, standard
                      shows the ingredient list with bilingual units, ratio
                      shows parts + the ratio label badge. */}
                  {!variation.content_locked && showFormulaCalculator && <Surface variant="inset" className="mt-4 overflow-hidden px-3 py-2">
                    {variation.measure_mode === "standard" || variation.measure_mode === "ratio" ? (
                      <>
                        <SpecRow
                          label={t(ui, "spec_target")}
                          value={`${variation.formula.target.pieces}×${variation.formula.target.weight_per_piece_g}G`}
                        />
                        {variation.measure_mode === "standard" ? (
                          <SpecRow
                            label={isFa ? "مجموع" : "Σ WEIGHT"}
                            value={modeWeightG(variation.formula, getIngredient) == null ? "—" : `${Math.round(modeWeightG(variation.formula, getIngredient)!)}G`}
                          />
                        ) : (
                          variation.ratio_label && (
                            <div className="flex items-center justify-between gap-3 border-b border-dashed border-line py-1.5">
                              <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                                {isFa ? "نسبت" : "RATIO"}
                              </span>
                              <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="font-bold">
                                {variation.ratio_label}
                              </Badge>
                            </div>
                          )
                        )}
                        <div className="mt-2 space-y-1.5">
                          {variation.formula.items.map((item) => {
                            const ingredient = getIngredient(item.ingredient);
                            const sourceUnit = item.unit ?? (variation.measure_mode === "ratio" ? "part" : "g");
                            const amount = `${localizeDigits(String(item.bakers_pct), isFa ? "fa" : "en")} ${unitLabel(sourceUnit, isFa)}`;
                            return (
                              <div key={item.ingredient} className="flex min-w-0 items-baseline justify-between gap-2">
                                <span className={cn("min-w-0 flex-1 break-words [overflow-wrap:anywhere]", isFa ? "font-body text-xs" : "font-mono text-[11px]")}>
                                  {ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient}
                                </span>
                                <span dir="ltr" className="max-w-[45%] shrink-0 break-words text-end font-mono text-[11px] font-bold">
                                  {amount}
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
                  </Surface>}

                  {!variation.content_locked && effectiveServings(variation, recipe) && <p className="mt-3 text-sm leading-6">{isFa ? `${effectiveServings(variation, recipe)!.toLocaleString("fa-IR")} پرس` : `${effectiveServings(variation, recipe)} servings`}</p>}
                  {!variation.content_locked && (openSteps.length > 0 || hasVideo) && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {openSteps.length > 0 && (
                        <Badge variant="outline" size="xs" dir={isFa ? "rtl" : "ltr"} className="gap-1">
                          <Clock3 className="h-3 w-3 text-ink-soft" aria-hidden />
                          <span>
                            {localizeDigits(String(openSteps.length), isFa ? "fa" : "en")} {t(ui, "steps_unit")}
                            {timedSteps > 0 ? ` · ${localizeDigits(String(timedSteps), isFa ? "fa" : "en")} ${t(ui, "timers_unit")}` : ""}
                          </span>
                        </Badge>
                      )}
                      {hasVideo && (
                        <Badge variant="mustard" size="xs" dir={isFa ? "rtl" : "ltr"} className="gap-1">
                          <Youtube className="h-3 w-3" aria-hidden />
                          <span>{t(ui, "video_badge")}</span>
                        </Badge>
                      )}
                    </div>
                  )}
                  {!variation.content_locked && computedNutrition?.variations[variation.slug] && <div><VariationCalorieBadge summary={computedNutrition.variations[variation.slug]} lang={isFa ? "fa" : "en"} verticalColor={vertical?.color ?? "mustard"} /></div>}
                  {variation.content_locked && <p className="mt-4 text-sm leading-7 text-ink-soft">{isFa ? "محتوای کامل این نسخه با عضویت باز می‌شود." : "Unlock the complete variation with a membership."}</p>}
                  <div className="mt-auto flex flex-col items-stretch gap-2 pt-5 sm:flex-row sm:flex-wrap sm:items-center">
                    <Button asChild size="sm" className="text-[11px]">
                      <Link href={`/recipes/${recipe.slug}/${variation.slug}`}>
                        {t(ui, "see_variation")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </Button>
                    {!variation.content_locked && (() => {
                      const cardMode = resolveRecipeGuidedMode(recipe, variation);
                      return (
                        <Button asChild variant="outline" size="sm" className="text-[10px]">
                          <Link href={guidedModeHref(recipe.slug, variation.slug, cardMode)}>
                            <GuidedModeIcon mode={cardMode} />
                            {guidedModeLabel(cardMode, isFa)}
                          </Link>
                        </Button>
                      );
                    })()}
                    <span
                      dir="ltr"
                      data-number-locale="latin"
                      className="truncate font-mono text-[10px] text-ink-soft sm:ms-auto sm:max-w-[45%]"
                      title={variation.source}
                    >
                      {variation.source}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
      </PageSection>

      {/* Supporting family material follows the variations so the page gets
          to its actionable choices first. */}
      {(recipe.rest_min != null ||
        recipe.video_url ||
        recipe.why_works_fa ||
        recipe.why_works_en ||
        recipe.safety_fa ||
        recipe.safety_en ||
        recipe.care ||
        (recipe.schedule && recipe.schedule.length > 0) ||
        (recipe.faq && recipe.faq.length > 0)) && (
        <PageSection tone="cream" ariaLabel="rich content">
          <RecipeRichContent recipe={recipe} />
        </PageSection>
      )}

      {/* ---------------- equipment (PHASE 1.3) ---------------- */}
      {recipe.equipment && recipe.equipment.length > 0 && (
        <PageSection tone="cream" ariaLabel={isFa ? "تجهیزات لازم" : "Equipment"}>
            <SectionHeader title={isFa ? "تجهیزات لازم" : "Equipment"} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recipe.equipment.map((item, i) => {
                const shell =
                  "flex items-center gap-3 surface-raised-sm p-3 hover-lift";
                const body = (
                  <>
                    <span
                      aria-hidden
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-surface-dim"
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
        </PageSection>
      )}

      {/* ---------------- pro tips (PHASE 1.3) ---------------- */}
      {recipe.tips && recipe.tips.length > 0 && (
        <PageSection tone="dim" ariaLabel={isFa ? "نکته‌های سرآشپز" : "Pro Tips"}>
            <SectionHeader title={isFa ? "نکته‌های سرآشپز" : "Pro Tips"} />
            <div className="space-y-4">
              {recipe.tips.map((tip, i) => {
                const text = isFa ? tip.text_fa || tip.text_en : tip.text_en || tip.text_fa;
                if (!text) return null;
                return tip.is_pro_tip ? (
                  <Surface
                    key={`tip-${i}`}
                    variant="dashed"
                    className="p-5"
                  >
                    <Badge variant="mustard" className="tracking-widest">
                      {isFa ? "نکتهٔ سرآشپز" : "PRO TIP"}
                    </Badge>
                    <p className="mt-3 leading-8 text-ink">{text}</p>
                  </Surface>
                ) : (
                  <Surface key={`tip-${i}`} variant="flat" className="border-line p-5">
                    <p className="leading-8 text-ink-soft">{text}</p>
                  </Surface>
                );
              })}
            </div>
        </PageSection>
      )}

      <RecipeRelatedSections recipe={recipe} memberPlaylists={memberPlaylists} />
    </div>
  );
}
