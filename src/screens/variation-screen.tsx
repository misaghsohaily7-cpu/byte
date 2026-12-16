"use client";
import { HealthCalorieLockedCard, RecipeNutritionCard } from "@/components/recipe/recipe-nutrition";
import { RecipeSocialBar } from "@/components/recipe/recipe-social-bar";
import { VariationFibonacciGallery } from "@/components/recipe/variation-fibonacci-gallery";
import type { RecipeCalorieGate } from "@/lib/nutrition-policy-shared";
import type { RecipeNutrition } from "@/lib/recipe-nutrition";
import { effectiveServings } from "@/lib/recipe-portions";
import { AccessPaywall } from "@/components/club/access-paywall";
import { AuthorBadge } from "@/components/public/author-badge";

/**
 * /recipes/:slug/:variation — VARIATION page.
 * Hero with technical spec badges + FERMENT.SYS panel · ingredients/formula
 * checklist and calculator · interactive METHOD timeline (persisted locally) ·
 * prev/next variation navigation · PRINT paper-recipe mode.
 * Page-level metadata + the Recipe JSON-LD (HowToStep instructions) are
 * rendered server-side by src/app/recipes/[slug]/[variation]/page.tsx
 * (R2 Batch B SSR migration).
 */

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Calculator, CheckCheck, ChevronDown, ClipboardList, Coffee, CookingPot, Copy, GlassWater, Heart, ListVideo, Printer, RotateCcw, Share2, Wheat, Youtube } from "lucide-react";
import { formatShoppingListText } from "@/lib/recipe-shopping-list";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { safeExternalUrl } from "@/lib/safe-external-url";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, formulaHydration, formulaTotalG, itemGrams, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { StepChecklistRow, StepSequenceConnector } from "@/components/retro/step-checklist-row";
import { LockedBlock } from "@/components/retro/locked-block";
import { SpecBadge } from "@/components/retro/spec-badge";

const CommentsSection = dynamic(() =>
  import("@/components/retro/comments-section").then((m) => m.CommentsSection),
);
const RecipeRichContent = dynamic(() =>
  import("@/components/retro/recipe-rich-content").then((m) => m.RecipeRichContent),
);
const RecipeRelatedSections = dynamic(() =>
  import("@/components/recipe/recipe-related-sections").then((m) => m.RecipeRelatedSections),
);
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { ScaleMultiplier } from "@/components/retro/scale-multiplier";
import { useIngredientProgress, useStepProgress } from "@/hooks/use-step-progress";
import { guidedModeHref, guidedModeLabel, resolveRecipeGuidedMode } from "@/lib/cook/guided-mode";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { localizeDigits } from "@/lib/design/numbers";
import type { Formula, Ingredient } from "@/data/types";
import { convertQuantity, formatConvertedAmount, UNITS, isUnitKey } from "@/lib/units";
import { MeasureUnitPicker, type MeasureDisplayUnit } from "@/components/recipe/measure-unit-picker";
import { formulaWeightGrams } from "@/lib/recipe-measures";
import { pixelBurst } from "@/lib/motion";

/** UX1 — the SCALE.SYS control is the shared <ScaleMultiplier/>; ?x= stays
 *  its persistence layer (shareable, survives reload). Bounds match the
 *  component (0.25–10, step 0.25); out-of-range URLs fall back to ×1. */
const SCALE_MIN = 0.25;
const SCALE_MAX = 10;
const PRO_NOTE_ROLES: Record<string, { fa: string; en: string }> = {
  cooking: { fa: "آشپز", en: "a cook" },
  bakery: { fa: "نانوا", en: "a baker" },
  pastry: { fa: "قناد", en: "a pastry chef" },
  coffee: { fa: "باریستا", en: "a barista" },
  drinks: { fa: "متخصص نوشیدنی", en: "a drinks specialist" },
  health: { fa: "کارشناس سلامت", en: "a health specialist" },
};

/** one spec row of the summary / formula panel */
function SpecRow({ label, value, isFa = false }: { label: string; value: string; isFa?: boolean }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-dashed border-line py-1.5 last:border-b-0">
      <span
        className={cn(
          "min-w-0 break-words text-ink-soft",
          isFa ? "font-body text-xs font-medium" : "font-mono text-[10px] uppercase tracking-widest",
        )}
      >
        {label}
      </span>
      <span dir="ltr" className="min-w-0 max-w-full break-words text-end font-mono text-xs font-bold text-ink">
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

function formulaAmountDisplay(
  formula: Formula,
  item: Formula["items"][number],
  measureMode: string,
  scale: number,
  displayUnit: MeasureDisplayUnit,
  ingredient: Ingredient | undefined,
  isFa: boolean,
) {
  const sourceAmount = measureMode === "bakers" ? itemGrams(formula, item.bakers_pct) * scale : item.bakers_pct;
  const sourceUnit = measureMode === "bakers" ? "g" : (item.unit ?? (measureMode === "ratio" ? "part" : "g"));
  const targetUnit = displayUnit === "mass" ? "g" : displayUnit === "cup" ? "cup" : "ml";
  const converted = convertQuantity(sourceAmount, sourceUnit, targetUnit, {
    densityGperMl: ingredient?.density_g_per_ml,
    cupWeightG: ingredient?.cup_weight_g,
    pieceWeightG: ingredient?.piece_weight_g,
  });
  if (converted) {
    const amount = localizeDigits(formatConvertedAmount(converted.amount, converted.unit), isFa ? "fa" : "en");
    return {
      amount: `${converted.approximate ? "≈ " : ""}${amount} ${isFa ? UNITS[converted.unit].fa : UNITS[converted.unit].en}`,
      approximate: converted.approximate,
    };
  }

  const amount = measureMode === "bakers"
    ? `${sourceAmount.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} ${isFa ? "گرم" : "g"}`
    : `${item.bakers_pct.toLocaleString(isFa ? "fa-IR" : "en-US")} ${measureMode === "ratio" && !item.unit ? (isFa ? "قسمت" : "parts") : unitLabel(item.unit, isFa)}`;
  return { amount, approximate: false };
}

/**
 * Responsive progress meter — segmented cells for short lists, smooth bar for
 * long lists so it never overflows narrow sidebars.
 */
function ProgressMeter({ done, total, complete, label, valueText }: { done: number; total: number; complete: boolean; label: string; valueText: string }) {
  const safeTotal = Math.max(0, total);
  const pct = safeTotal > 0 ? Math.min(100, Math.round((done / safeTotal) * 100)) : 0;

  return (
    <div
      dir="ltr"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={safeTotal}
      aria-valuenow={done}
      aria-valuetext={valueText}
      aria-label={label}
      className="flex w-full max-w-full items-center gap-1 overflow-hidden rounded-base border-2 border-border bg-cream p-1"
    >
      {safeTotal > 0 && safeTotal <= 12 ? (
        Array.from({ length: safeTotal }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "h-2 min-w-[4px] flex-1 rounded-[2px] border border-border/70 transition-colors duration-[var(--dur-key)]",
              i < done ? (complete ? "bg-leaf-deep" : "bg-mustard") : "bg-surface",
            )}
          />
        ))
      ) : (
        <span aria-hidden className="relative block h-2 w-full overflow-hidden rounded-[2px] bg-surface">
          <span
            className={cn(
              "block h-full transition-[width,background-color] duration-200 ease-out",
              complete ? "bg-leaf-deep" : "bg-mustard",
            )}
            style={{ width: `${pct}%` }}
          />
        </span>
      )}
    </div>
  );
}

export function VariationScreen({
  slug,
  variation: variationSlug,
  computedNutrition,
  calorieGate,
  memberPlaylists = [],
  initialCookCount = 0,
  initialRatingAverage = 0,
  initialRatingCount = 0,
}: {
  slug: string;
  variation: string;
  computedNutrition?: RecipeNutrition;
  calorieGate?: RecipeCalorieGate;
  memberPlaylists?: PublicPlaylistSummary[];
  initialCookCount?: number;
  initialRatingAverage?: number;
  initialRatingCount?: number;
}) {
  const { formulaSalt, getIngredient, getVertical, getVariation } = useContent();
  const [displayUnit, setDisplayUnit] = useState<MeasureDisplayUnit>("mass");
  const [mobileIngredientsOpen, setMobileIngredientsOpen] = useState(false);
  const { t, isFa } = useLanguage();
  const ui = UI.variation as Record<string, string>;
  const familyUi = UI.family as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const favs = UI.favorites as Record<string, string>;
  const logUi = UI.log as Record<string, string>;
  const { isFavorite, toggleFavorite } = useFavorites();
  const { toast } = useToast();

  /* batch scale — lives in the URL (?x=2) like every other BYTE control,
     so a doubled batch is shareable and survives a reload */
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawX = Number(searchParams.get("x"));

  const found = getVariation(slug, variationSlug);
  const recipe = found?.recipe;
  const variation = found?.variation;
  const showFormulaCalculator = recipe?.show_formula_calculator !== false;
  // Ignore any stale ?x= query when this recipe has scaling disabled.
  const scale = showFormulaCalculator && Number.isFinite(rawX) && rawX >= SCALE_MIN && rawX <= SCALE_MAX ? rawX : 1;
  const vertical = recipe ? getVertical(recipe.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const proNoteRole = PRO_NOTE_ROLES[vertical?.id ?? ""] ?? { fa: "متخصص این حوزه", en: "a field specialist" };
  const proNotesTitle = isFa
    ? `یادداشت‌های حرفه‌ای ${proNoteRole.fa}`
    : `Professional notes for ${proNoteRole.en}`;
  const proNotesSub = isFa
    ? "نکته‌های اعضای بایت‌کلاب دربارهٔ تکنیک‌ها، خطاهای رایج و جزئیات تخصصی این حوزه."
    : "Member-only notes on techniques, common pitfalls and the details of this field.";
  const lockedProNotes = isFa
    ? `این یادداشت‌های تخصصی بخش ${vertical?.name_fa || "این دستور"} فقط برای اعضای استودیوی بایت در دسترس است. با عضویت می‌توانید به آن‌ها دسترسی داشته باشید.`
    : `These professional notes for ${proNoteRole.en} cover ${vertical?.name_en || "this recipe"} and are available to BYTE STUDIO members. Unlock them with a membership.`;

  /* live tab title — flips with the language toggle (server metadata stays FA) */
  useEffect(() => {
    const hit = getVariation(slug, variationSlug);
    setLiveTabTitle(
      hit
        ? {
            fa: `${hit.variation.name_fa} — ${hit.recipe.title_fa}`,
            en: `${hit.variation.name_en} — ${hit.recipe.title_en}`,
          }
        : null,
    );
    return () => setLiveTabTitle(null);
  }, [slug, variationSlug, getVariation]);

  /* step ticks — recipe-scope key so a variation shares progress across languages.
     R5b Phase 3: locked steps stay visible in the timeline but are NOT
     tickable and NOT counted (the checklist tracks only openable work). */
  const progressKey = found ? `${found.recipe.slug}/${variation!.slug}` : "";
  const stepCount = variation ? variation.steps.filter((b) => !b.locked).length : 0;
  const steps = useStepProgress(progressKey || "none", stepCount);
  const ingredientCount = variation?.formula.items.length ?? 0;
  const ingredientsProgress = useIngredientProgress(progressKey || "none", ingredientCount);


  /* ---------------- not found: CRUMB state ---------------- */
  if (!recipe || !variation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-cream px-6 py-24 text-center">
        <PixelCrumb size={120} />
        <h1 className="mt-6 max-w-[40ch] font-display text-2xl font-bold">{t(ui, "not_found")}</h1>
        <Button asChild className="mt-8 text-xs">
          <Link href={slug ? `/recipes/${slug}` : "/recipes"}>{t(familyUi, "back_all")}</Link>
        </Button>
      </div>
    );
  }

  if (recipe.content_locked || variation.content_locked) {
    return (
      <div className="flex flex-1 flex-col">
        <Breadcrumbs className="no-print" items={[
          { label: isFa ? recipesUi.title_fa : recipesUi.title_en, to: "/recipes" },
          { label: isFa ? recipe.title_fa : recipe.title_en, to: `/recipes/${recipe.slug}` },
          { label: isFa ? variation.name_fa : variation.name_en },
        ]} />
        <div className="flex flex-1 items-center justify-center bg-cream px-4 py-16">
          <AccessPaywall
            level={variation.access_level ?? recipe.access_level ?? "club"}
            isFa={isFa}
            fromSlug={`${recipe.slug}/${variation.slug}`}
            summary={variation.locked_summary ?? recipe.locked_summary}
          />
        </div>
      </div>
    );
  }

  const formula = variation.formula;
  const servingCount = effectiveServings(variation, recipe);
  /* UNIFIED QUANTITY MODEL — the formula section renders per measure mode */
  const measureMode = variation.measure_mode ?? "bakers";
  const standardWeightG = measureMode === "standard" ? modeWeightG(formula, getIngredient) : 0;
  const standardWeightText = standardWeightG === null
    ? "—"
    : standardWeightG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 0 });
  const hydration = formulaHydration(formula);
  const salt = formulaSalt(formula);
  const totalG = formulaTotalG(formula);
  const totalPct = formula.items.reduce((sum, item) => sum + item.bakers_pct, 0);
  /* scaled batch math — baker's % is invariant, grams scale linearly */
  const scaledPieces = formula.target.pieces * scale;
  const piecesFmt = Number.isInteger(scaledPieces) ? String(scaledPieces) : scaledPieces.toFixed(1);
  const scaledTotal = totalG * scale;
  const saved = isFavorite(recipe.slug);
  const stepBlocks = variation.steps;
  /* dense progress index per step (unlocked steps only) — declarative, so
     the persisted tick array stays compact and the meter stays honest */
  const stepRenderList = stepBlocks.map((block, i) => ({
    block,
    progressIdx: block.locked ? -1 : stepBlocks.slice(0, i).filter((b) => !b.locked).length,
  }));
  const checklistComplete = steps.done === steps.total && steps.total > 0;
  const ingredientsComplete = ingredientsProgress.done === ingredientsProgress.total && ingredientsProgress.total > 0;
  const safeVideoUrl = safeExternalUrl(variation.video_url ?? recipe.video_url);
  const hasIngredientsColumn = showFormulaCalculator || formula.items.length > 0;
  const hasRichContent = Boolean(
    recipe &&
      (recipe.rest_min != null ||
        variation.video_url ||
        recipe.video_url ||
        recipe.why_works_fa ||
        recipe.why_works_en ||
        recipe.safety_fa ||
        recipe.safety_en ||
        recipe.care ||
        (recipe.schedule && recipe.schedule.length > 0) ||
        (recipe.faq && recipe.faq.length > 0)),
  );
  const hasDetailsSection = Boolean(hasRichContent || variation.pro_notes || variation.pro_notes_locked);
  const guideMode = resolveRecipeGuidedMode(recipe, variation);
  const guideHref = guidedModeHref(recipe.slug, variation.slug, guideMode);
  const guideLabel = guidedModeLabel(guideMode, isFa);
  const GuideModeIcon = guideMode === "bake" ? Wheat : guideMode === "brew" ? Coffee : guideMode === "mix" ? GlassWater : CookingPot;

  const hasFermentationDetails =
    variation.fermentation.type !== "none" &&
    Boolean(variation.fermentation.type?.trim()) &&
    (variation.fermentation.time_h > 0 || variation.fermentation.temp_c > 0);
  const fermentLabel =
    variation.fermentation.type === "cold"
      ? t(familyUi, "ferment_cold")
      : variation.fermentation.type === "room"
        ? t(familyUi, "ferment_room")
        : variation.fermentation.type.toUpperCase();
  const heroStoryParagraphs = (isFa ? recipe.story_fa : recipe.story_en)
    ?.map((paragraph) => paragraph.trim())
    .filter(Boolean) ?? [];
  const heroDescription = (isFa ? recipe.description_fa : recipe.description_en)?.trim() ?? "";
  const heroStoryBody = heroStoryParagraphs[0] ?? "";
  const heroPrimaryStory = heroStoryBody || heroDescription;

  /* prev/next — wrap-around (retro game style); hidden for single-variation families */
  const varIndex = recipe.variations.findIndex((v) => v.slug === variation.slug);
  const hasNav = recipe.variations.length > 1;
  const prevVariation =
    recipe.variations[(varIndex - 1 + recipe.variations.length) % recipe.variations.length];
  const nextVariation = recipe.variations[(varIndex + 1) % recipe.variations.length];

  function onSave(anchor: HTMLElement) {
    if (!saved) void pixelBurst(anchor);
    toggleFavorite(recipe!.slug);
    toast({
      description: isFa
        ? saved
          ? favs.removed_fa
          : favs.added_fa
        : saved
          ? favs.removed_en
          : favs.added_en,
    });
  }

  function setScale(next: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === 1) params.delete("x");
    else params.set("x", String(next));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  /* CLIP.SYS — the formula as a plain-text shopping list, at the CURRENT
     batch scale, ready for the notes app or a phone message */
  function buildFormulaText(): string {
    const title = isFa
      ? `${recipe!.title_fa} — ${variation!.name_fa}`
      : `${recipe!.title_en} — ${variation!.name_en}`;
    const lines: string[] = [];
    lines.push(`BYTE · ${title}`);
    lines.push(
      `${piecesFmt} × ${formula.target.weight_per_piece_g}G = ${scaledTotal.toFixed(0)}G` +
        (scale !== 1 ? ` (×${scale} BATCH)` : ""),
    );
    lines.push("-".repeat(32));
    for (const item of formula.items) {
      const ingredient = getIngredient(item.ingredient);
      const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
      lines.push(
        `${name} — ${item.bakers_pct.toFixed(1)}% — ${(itemGrams(formula, item.bakers_pct) * scale).toFixed(0)}g`,
      );
    }
    lines.push("-".repeat(32));
    lines.push(`TOTAL — ${totalPct.toFixed(1)}% — ${scaledTotal.toFixed(0)}g`);
    lines.push(`— byte.food/recipes/${recipe!.slug}/${variation!.slug}`);
    return lines.join("\n");
  }

  function onCopyFormula() {
    const okMsg = isFa ? ui.formula_copied_fa : ui.formula_copied_en;
    const failMsg = isFa ? logUi.copy_failed_fa : logUi.copy_failed_en;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(buildFormulaText())
        .then(() => toast({ description: okMsg }))
        .catch(() => toast({ description: failMsg }));
    } else {
      toast({ description: failMsg });
    }
  }

  function onCopyShoppingList() {
    const currentUrl =
      typeof window !== "undefined"
        ? window.location.href
        : `https://byte.food/recipes/${recipe!.slug}/${variation!.slug}`;
    const result = formatShoppingListText({
      recipeTitle: isFa ? recipe!.title_fa : recipe!.title_en,
      variationName: isFa ? variation!.name_fa : variation!.name_en,
      url: currentUrl,
      isFa,
      items: formula.items.map((item, idx) => {
        const ingredient = getIngredient(item.ingredient);
        const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
        const display = formulaAmountDisplay(
          formula,
          item,
          measureMode,
          scale,
          displayUnit,
          ingredient,
          isFa,
        );
        return {
          name,
          amount: display.amount,
          checked: ingredientsProgress.state[idx] ?? false,
        };
      }),
    });

    if (result.allChecked) {
      toast({ description: t(ui, "shopping_list_all_ready") });
      return;
    }

    const failMsg = isFa ? logUi.copy_failed_fa : logUi.copy_failed_en;
    const countLabel = isFa
      ? result.remainingCount.toLocaleString("fa-IR")
      : String(result.remainingCount);
    const okMsg = t(ui, "shopping_list_copied").replace("{count}", countLabel);

    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(result.text)
        .then(() => toast({ description: okMsg }))
        .catch(() => toast({ description: failMsg }));
    } else {
      toast({ description: failMsg });
    }
  }

  function onShareLink() {
    if (typeof window === "undefined") return;
    const shareUrl = window.location.href;
    const shareTitle = isFa
      ? `${recipe!.title_fa} — ${variation!.name_fa}`
      : `${recipe!.title_en} — ${variation!.name_en}`;
    if (navigator.share) {
      void navigator.share({ title: shareTitle, url: shareUrl }).catch(() => {});
      return;
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(() => toast({ description: t(ui, "share_copied") }))
        .catch(() => {});
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* print-only masthead — branded paper recipes */}
      <div className="hidden border-b-2 border-border px-6 py-4 print:block">
        <div className="flex items-baseline justify-between gap-4">
          <ByteWordmark className="font-display text-xl font-black tracking-tight" />
          <p dir="ltr" className="font-mono text-[9pt] text-ink-soft">
            byte.food/recipes/{recipe.slug}/{variation.slug}
          </p>
        </div>
        <p className="mt-1 font-mono text-[8pt] uppercase tracking-widest text-ink-soft">
          {isFa ? recipe.title_fa : recipe.title_en} — {isFa ? variation.name_fa : variation.name_en} ·{" "}
          {new Date().toLocaleDateString(isFa ? "fa-IR" : "en-US")}
          {scale !== 1 ? ` · ×${scale} BATCH` : ""}
        </p>
      </div>

      <Breadcrumbs className="no-print" items={[
          { label: isFa ? recipesUi.title_fa : recipesUi.title_en, to: "/recipes" },
          { label: isFa ? recipe.title_fa : recipe.title_en, to: `/recipes/${recipe.slug}` },
          { label: isFa ? variation.name_fa : variation.name_en },
        ]}
      />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-border bg-[color-mix(in_srgb,var(--vertical-primary)_5%,var(--color-cream))]">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-11">
          <div className="grid items-start gap-8 md:grid-cols-2 md:gap-10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn("gap-1.5", color.chip)}>
                {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
              </Badge>
              {hasFermentationDetails && <Badge
                variant={variation.fermentation.type === "cold" ? "solidLeaf" : "mustard"}
              >
                {fermentLabel}
              </Badge>}
              {servingCount && (
                <span
                  dir={isFa ? "rtl" : "ltr"}
                  className="inline-flex max-w-full flex-wrap items-center rounded-base border border-line bg-surface/80 px-2.5 py-0.5 break-words text-xs font-medium text-ink-soft"
                >
                  {isFa ? `خروجی: ${(servingCount * scale).toLocaleString("fa-IR")} پرس` : `Yield: ${servingCount * scale} servings`}
                  {showFormulaCalculator && (variation.measure_mode ?? "bakers") === "bakers" && (isFa
                    ? ` · هر پرس ${(formula.target.pieces * formula.target.weight_per_piece_g / servingCount).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} گرم خمیر`
                    : ` · ${(formula.target.pieces * formula.target.weight_per_piece_g / servingCount).toFixed(1)} g dough / serving`)}
                </span>
              )}
            </div>

            <h1 className="mt-3 break-words [overflow-wrap:anywhere] font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-[2.6rem]">
              {isFa ? variation.name_fa : variation.name_en}
            </h1>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm leading-6 text-ink-soft">
              <p>
                {t(ui, "family_label")}{" "}
                <Link
                  href={`/recipes/${recipe.slug}`}
                  className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4 hover:text-brand-deep"
                >
                  {isFa ? recipe.title_fa : recipe.title_en}
                </Link>
              </p>
              {variation.author && <AuthorBadge author={variation.author} />}
            </div>

            {heroPrimaryStory && (
              <div className="mt-4 max-w-[58ch] border-s-2 border-[var(--vertical-primary)]/45 ps-3.5">
                {heroDescription && (
                  <p className="body-fa text-sm font-medium leading-7 text-ink/90">
                    {heroDescription}
                  </p>
                )}
              </div>
            )}

            {showFormulaCalculator && <div className="mt-5 flex flex-wrap gap-2">
              <SpecBadge
                label={t(familyUi, "spec_target")}
                value={`${formula.target.pieces}×${formula.target.weight_per_piece_g}G`}
              />
              <SpecBadge label={t(familyUi, "spec_hyd")} value={`${hydration.toFixed(1)}%`} />
              <SpecBadge label={t(familyUi, "spec_salt")} value={`${salt.toFixed(1)}%`} />
              {hasFermentationDetails && <SpecBadge
                label={t(familyUi, "spec_ferment")}
                value={`${variation.fermentation.time_h}H @ ${variation.fermentation.temp_c}°C`}
              />}
            </div>}

            <div className="no-print mt-6 flex flex-wrap items-center gap-2.5">
              <Button asChild className={cn("text-xs", isFa && "font-body font-bold")}>
                <Link href={guideHref}>
                  <GuideModeIcon className="h-4 w-4" aria-hidden />
                  {guideLabel}
                </Link>
              </Button>
              {safeVideoUrl && (
                <Button asChild variant="outline" className={cn("text-xs", isFa && "font-body font-semibold")}>
                  <a href={safeVideoUrl} target="_blank" rel="noopener noreferrer">
                    <Youtube className="h-4 w-4 text-brand-deep" aria-hidden />
                    {t(ui, "watch_video")}
                  </a>
                </Button>
              )}
              <Button
                variant={saved ? "mustard" : "outline"}
                onClick={(event) => onSave(event.currentTarget)}
                aria-pressed={saved}
                aria-label={t(familyUi, "save_aria")}
                className={cn("text-xs", isFa && "font-body font-semibold")}
              >
                <Heart className={cn("h-4 w-4", saved && "fill-current")} aria-hidden />
                {saved ? t(familyUi, "saved") : t(familyUi, "save")}
              </Button>
              <Button
                variant="outline"
                onClick={() => window.print()}
                aria-label={t(ui, "print_aria")}
                className={cn("text-xs", isFa && "font-body font-semibold")}
              >
                <Printer className="h-4 w-4" aria-hidden />
                {t(ui, "print")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={onShareLink}
                className={cn("text-xs", isFa && "font-body font-semibold")}
              >
                <Share2 className="h-4 w-4" aria-hidden />
                {t(ui, "share")}
              </Button>
            </div>
            <RecipeSocialBar
              recipeSlug={recipe.slug}
              variationSlug={variation.slug}
              titleFa={recipe.title_fa}
              titleEn={recipe.title_en}
              variationFa={variation.name_fa}
              variationEn={variation.name_en}
              vertical={recipe.vertical}
              initialCookCount={initialCookCount}
              initialRatingAverage={initialRatingAverage}
              initialRatingCount={initialRatingCount}
            />
            {variation.source && (
              <p dir={isFa ? "rtl" : "ltr"} className="mt-5 border-t border-line/70 pt-3 break-words text-start text-xs leading-6 text-ink-soft">
                {t(familyUi, "source_label")}: <bdi dir="auto" data-number-locale="latin" className="[overflow-wrap:anywhere]">{variation.source}</bdi>
              </p>
            )}
            {memberPlaylists.length > 0 && (
              <div className="no-print mt-4 flex flex-wrap items-center gap-2">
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
          </div>

          {/* hero variation photo / Fibonacci gallery + compact nutrition strip underneath */}
          <div {...color.data} className="min-w-0">
            <VariationFibonacciGallery
              recipe={recipe}
              activeVariationSlug={variation.slug}
              isFa={isFa}
              priority
            />
            {computedNutrition ? (
              <RecipeNutritionCard
                verticalColor={vertical?.color ?? "leaf"}
                lang={isFa ? "fa" : "en"}
                nutrition={{
                  ...computedNutrition,
                  kcal: computedNutrition.kcal * scale,
                  proteinG: computedNutrition.proteinG == null ? null : computedNutrition.proteinG * scale,
                  carbsG: computedNutrition.carbsG == null ? null : computedNutrition.carbsG * scale,
                  fatG: computedNutrition.fatG == null ? null : computedNutrition.fatG * scale,
                  fiberG: computedNutrition.fiberG == null ? null : computedNutrition.fiberG * scale,
                }}
              />
            ) : calorieGate === "locked-pro" ? (
              <HealthCalorieLockedCard lang={isFa ? "fa" : "en"} />
            ) : null}
          </div>
          </div>

          {heroPrimaryStory && (
            <article
              aria-label={isFa ? "معرفی این نسخه" : "Variation overview"}
              className="mt-8 rounded-base border-2 border-border border-s-4 border-s-brand bg-surface p-5 shadow-hard sm:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="size-4 shrink-0 text-brand-deep" aria-hidden />
                  <h2 className="font-display text-lg font-extrabold text-ink sm:text-xl">
                    {isFa ? "معرفی این نسخه" : "About this variation"}
                  </h2>
                </div>
                {variation.source && (
                  <span dir="ltr" className="font-mono text-[11px] font-semibold text-ink-soft">
                    {variation.source}
                  </span>
                )}
              </div>
              <div dir={isFa ? "rtl" : "ltr"} className="mt-4 max-w-[78ch] space-y-3">
                {heroStoryParagraphs.length > 0 ? (
                  heroStoryParagraphs.map((paragraph, i) => (
                    <p key={i} className={cn("body-fa leading-8 text-ink-soft", i === 0 && "font-medium text-ink")}>
                      {paragraph}
                    </p>
                  ))
                ) : (
                  <p className="body-fa leading-8 text-ink-soft">{heroPrimaryStory}</p>
                )}
              </div>
            </article>
          )}
        </div>
      </section>

      {/* ---------------- sticky quick-jump bar ---------------- */}
      <nav
        aria-label={isFa ? "پرش سریع در دستور" : "Jump to recipe section"}
        className="no-print sticky top-[var(--site-header-h)] z-30 border-b border-line bg-cream shadow-hard-xs"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
            {hasIngredientsColumn && (
              <>
                <button
                  type="button"
                  aria-expanded={mobileIngredientsOpen}
                  aria-controls="mobile-sticky-ingredients"
                  onClick={() => setMobileIngredientsOpen((open) => !open)}
                  className={cn(
                    "inline-flex !min-h-9 h-9 shrink-0 items-center gap-1.5 rounded-base border border-border/70 px-3 py-1.5 font-body text-xs font-bold !shadow-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:hidden",
                    mobileIngredientsOpen
                      ? "!bg-mustard text-ink-on-accent"
                      : "!bg-secondary-background text-ink hover:!bg-mustard hover:text-ink-on-accent",
                  )}
                >
                  <span>{isFa ? "مواد لازم" : "Ingredients"}</span>
                  <span dir="ltr" className="font-mono text-[10px] opacity-80">
                    {localizeDigits(String(ingredientsProgress.done), isFa ? "fa" : "en")}/
                    {localizeDigits(String(ingredientsProgress.total), isFa ? "fa" : "en")}
                  </span>
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 transition-transform duration-150", mobileIngredientsOpen && "rotate-180")}
                    aria-hidden
                  />
                </button>
                <a
                  href="#ingredients"
                  className="hidden min-h-9 shrink-0 items-center rounded-base border border-border/50 bg-secondary-background px-3 py-1.5 font-body text-xs font-semibold text-ink transition-colors hover:border-border hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:inline-flex"
                >
                  {isFa ? "مواد لازم" : "Ingredients"}
                </a>
              </>
            )}
            <a
              href="#method"
              className="inline-flex min-h-9 shrink-0 items-center rounded-base border border-border/50 bg-secondary-background px-3 py-1.5 font-body text-xs font-semibold text-ink transition-colors hover:border-border hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {isFa ? "مراحل پخت" : "Method"}
            </a>
            {hasDetailsSection && (
              <a
                href="#details"
                className="inline-flex min-h-9 shrink-0 items-center rounded-base border border-border/50 bg-secondary-background px-3 py-1.5 font-body text-xs font-semibold text-ink transition-colors hover:border-border hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {isFa ? "نکات و جزئیات" : "Notes & details"}
              </a>
            )}
            <a
              href="#comments"
              className="inline-flex min-h-9 shrink-0 items-center rounded-base border border-border/50 bg-secondary-background px-3 py-1.5 font-body text-xs font-semibold text-ink transition-colors hover:border-border hover:bg-mustard hover:text-ink-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {isFa ? "دیدگاه‌ها" : "Comments"}
            </a>
          </div>
          <Button asChild size="icon-sm" variant="default" className="h-9 min-h-9 w-9 shrink-0">
            <Link href={guideHref} aria-label={guideLabel} title={guideLabel}>
              <CookingPot className="h-4 w-4" aria-hidden />
              <span className="sr-only">{guideLabel}</span>
            </Link>
          </Button>
        </div>

        {hasIngredientsColumn && mobileIngredientsOpen && (
          <div
            id="mobile-sticky-ingredients"
            className="no-print max-h-[55dvh] overflow-y-auto border-t-2 border-line bg-surface-dim px-4 py-3 shadow-hard md:hidden"
          >
            <ol className="space-y-0">
              {formula.items.map((item, index) => {
                const ingredient = getIngredient(item.ingredient);
                const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
                const amount = formulaAmountDisplay(
                  formula,
                  item,
                  measureMode,
                  scale,
                  displayUnit,
                  ingredient,
                  isFa,
                );
                return (
                  <StepChecklistRow
                    key={`mobile-${item.ingredient}`}
                    index={index}
                    text={name}
                    checked={ingredientsProgress.state[index] ?? false}
                    onToggle={() => ingredientsProgress.toggle(index)}
                    isLast={index === formula.items.length - 1}
                    checkLabel={isFa ? "علامت‌گذاری ماده" : "Check ingredient"}
                    endSlot={
                      <span dir={isFa ? "rtl" : "ltr"} className="block break-words font-mono text-xs font-bold text-ink sm:whitespace-nowrap">
                        {amount.amount}
                      </span>
                    }
                  />
                );
              })}
            </ol>
          </div>
        )}
      </nav>

      {/* ---------------- UNIFIED INGREDIENTS (STICKY) + FULL COOKING BODY ---------------- */}
      <section aria-label={isFa ? "مواد لازم و مراحل اجرا" : "Ingredients and method"} className="border-b-2 border-border bg-cream">
        <div
          className={cn(
            "mx-auto grid w-full max-w-6xl items-start gap-8 px-4 py-8 sm:px-6 md:py-10",
            hasIngredientsColumn && "md:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)] lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)]",
          )}
        >
          {hasIngredientsColumn && (
            <aside
              id="ingredients"
              className="print-flow min-w-0 scroll-mt-32 md:sticky md:top-[7.5rem] md:self-start md:max-h-[calc(100dvh-8.5rem)] lg:top-[calc(var(--site-header-h)+4.25rem)] lg:max-h-[calc(100dvh-var(--site-header-h)-5.25rem)] md:overflow-y-auto md:overscroll-contain md:p-0.5"
            >
              <Surface variant="raised" className="overflow-hidden bg-cream p-4 sm:p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-bold sm:text-2xl">
                    {showFormulaCalculator ? t(ui, "formula_title") : isFa ? "مواد لازم" : "Ingredients"}
                  </h2>
                  <span dir="ltr" className="shrink-0 font-mono text-xs font-bold text-ink-soft">
                    {ingredientsProgress.done.toLocaleString(isFa ? "fa-IR" : "en-US")}/
                    {ingredientsProgress.total.toLocaleString(isFa ? "fa-IR" : "en-US")}
                  </span>
                </div>
                {showFormulaCalculator && (
                  <p className="mt-1.5 text-xs leading-6 text-ink-soft sm:text-sm">{t(ui, "formula_sub")}</p>
                )}

                {showFormulaCalculator && (
                  measureMode === "bakers" ? (
                    <>
                      <ScaleMultiplier value={scale} onChange={setScale} className="mt-4 tool-card" />
                      <div className="no-print mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <p dir={isFa ? "rtl" : "ltr"} className={cn("font-bold tracking-wider text-ink", isFa ? "font-body text-xs" : "font-mono text-[11px]")}>
                          {isFa
                            ? `خروجی: ${localizeDigits(piecesFmt, "fa")} × ${localizeDigits(String(formula.target.weight_per_piece_g), "fa")} گرم = ${localizeDigits(scaledTotal.toFixed(0), "fa")} گرم`
                            : `YIELD: ${piecesFmt}×${formula.target.weight_per_piece_g}G=${scaledTotal.toFixed(0)}G`}
                        </p>
                        <p
                          className={cn(
                            "text-ink-soft",
                            isFa ? "font-body text-xs" : "font-mono text-[10px] uppercase tracking-widest",
                          )}
                        >
                          {t(ui, "scale_note")}
                        </p>
                      </div>
                    </>
                  ) : (
                    <Surface variant="raised-sm" className="no-print mt-4 flex flex-wrap items-center gap-3 bg-surface px-3 py-2.5">
                      {measureMode === "standard" ? (
                        <Badge dir="ltr" variant="outline" className="bg-cream text-[11px]">
                          Σ {standardWeightText} {isFa ? "گرم" : "G"}
                        </Badge>
                      ) : (
                        <Badge variant="mustard" className="text-[11px]">
                          {variation.ratio_label ?? (isFa ? "نسبت" : "PARTS")}
                        </Badge>
                      )}
                    </Surface>
                  )
                )}

                <div className="mt-4 space-y-3">
                  <div className="space-y-2.5 border-b border-line pb-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-body font-semibold text-ink-soft">
                        {isFa ? "مواد آماده" : "Ingredients ready"}
                      </span>
                      <span dir="ltr" className="font-mono font-bold text-ink">
                        {ingredientsProgress.done.toLocaleString(isFa ? "fa-IR" : "en-US")}/
                        {ingredientsProgress.total.toLocaleString(isFa ? "fa-IR" : "en-US")}
                      </span>
                    </div>

                    <ProgressMeter
                      done={ingredientsProgress.done}
                      total={ingredientsProgress.total}
                      complete={ingredientsComplete}
                      label={isFa ? "آمادگی مواد لازم" : "Ingredient readiness"}
                      valueText={
                        isFa
                          ? `${ingredientsProgress.done} از ${ingredientsProgress.total} ماده`
                          : `${ingredientsProgress.done} of ${ingredientsProgress.total} ingredients`
                      }
                    />

                    <div className="no-print flex items-center gap-2 pt-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={onCopyShoppingList}
                        disabled={formula.items.length === 0}
                        className="min-h-10 min-w-0 flex-1 gap-1.5 bg-cream px-2.5 font-body text-xs font-bold normal-case tracking-normal text-ink hover:bg-surface"
                      >
                        <ClipboardList className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
                        <span className="truncate">{t(ui, "copy_shopping_list")}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="mustard"
                        onClick={() => ingredientsProgress.setAll(true)}
                        disabled={ingredientsComplete || ingredientsProgress.total === 0}
                        aria-pressed={ingredientsComplete}
                        className="min-h-10 min-w-0 flex-1 gap-1.5 px-2.5 font-body text-xs font-bold normal-case tracking-normal"
                      >
                        <CheckCheck className="h-4 w-4 shrink-0" aria-hidden />
                        <span className="truncate">{isFa ? "همه را دارم" : "Have all"}</span>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        onClick={ingredientsProgress.reset}
                        disabled={ingredientsProgress.done === 0}
                        aria-hidden={ingredientsProgress.done === 0}
                        tabIndex={ingredientsProgress.done === 0 ? -1 : 0}
                        aria-label={isFa ? "بازنشانی تیک مواد" : "Reset ingredient checks"}
                        title={isFa ? "بازنشانی تیک مواد" : "Reset ingredient checks"}
                        className={cn(
                          "h-10 w-10 shrink-0 bg-cream text-ink hover:bg-mustard",
                          ingredientsProgress.done === 0 && "hidden",
                        )}
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </div>

                  {measureMode !== "ratio" && (
                    <div className="border-b border-line pb-3.5">
                      <MeasureUnitPicker value={displayUnit} onChange={setDisplayUnit} isFa={isFa} />
                    </div>
                  )}

                  <ol className="space-y-0">
                    {formula.items.map((item, index) => {
                      const ingredient = getIngredient(item.ingredient);
                      const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
                      const amount = formulaAmountDisplay(
                        formula,
                        item,
                        measureMode,
                        scale,
                        displayUnit,
                        ingredient,
                        isFa,
                      );
                      return (
                        <StepChecklistRow
                          key={item.ingredient}
                          index={index}
                          text={name}
                          checked={ingredientsProgress.state[index] ?? false}
                          onToggle={() => ingredientsProgress.toggle(index)}
                          isLast={index === formula.items.length - 1}
                          checkLabel={isFa ? "علامت‌گذاری ماده" : "Check ingredient"}
                          endSlot={
                            <span className="min-w-0 text-end">
                              <span
                                dir={isFa ? "rtl" : "ltr"}
                                className="block break-words font-mono text-xs font-bold text-ink sm:whitespace-nowrap"
                              >
                                {amount.amount}
                              </span>
                              {showFormulaCalculator && measureMode === "bakers" && (
                                <span dir="ltr" className="mt-0.5 block break-words font-mono text-[10px] text-ink-soft sm:whitespace-nowrap">
                                  {item.bakers_pct.toLocaleString(isFa ? "fa-IR" : "en-US", {
                                    maximumFractionDigits: 1,
                                  })}
                                  %{item.is_flour ? (isFa ? " · آرد پایه" : " · BASE FLOUR") : ""}
                                </span>
                              )}
                            </span>
                          }
                        />
                      );
                    })}
                  </ol>
                </div>

                {showFormulaCalculator && (
                  <div className="mt-4 space-y-3 border-t-2 border-line pt-4">
                    <div className="space-y-1">
                      <SpecRow
                        isFa={isFa}
                        label={t(familyUi, "spec_target")}
                        value={
                          measureMode === "bakers"
                            ? `${piecesFmt}×${formula.target.weight_per_piece_g}G=${scaledTotal.toFixed(0)}G`
                            : `${piecesFmt}×${formula.target.weight_per_piece_g}G`
                        }
                      />
                      {measureMode === "bakers" ? (
                        <>
                          <SpecRow isFa={isFa} label={t(familyUi, "spec_hyd")} value={`${hydration.toFixed(1)}%`} />
                          <SpecRow isFa={isFa} label={t(familyUi, "spec_salt")} value={`${salt.toFixed(1)}%`} />
                        </>
                      ) : measureMode === "standard" ? null : (
                        variation.ratio_label && (
                          <SpecRow isFa={isFa} label={isFa ? "نسبت" : "RATIO"} value={variation.ratio_label} />
                        )
                      )}
                    </div>

                    {measureMode === "bakers" && (
                      <>
                        <p className={cn("text-ink-soft", isFa ? "font-body text-xs leading-5" : "font-mono text-[10px] leading-5")}>
                          ■ {t(ui, "flour_note")}
                        </p>
                        <div className="no-print grid gap-2">
                          <Button
                            variant="mustard"
                            size="sm"
                            onClick={onCopyFormula}
                            aria-label={t(ui, "copy_formula_aria")}
                            className="w-full font-body text-xs font-bold"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                            {t(ui, "copy_formula")}
                          </Button>
                          <Button asChild variant="outline" size="sm" className="w-full font-body text-xs font-semibold">
                            <Link
                              href={`/tools/bread-scaler?recipe=${encodeURIComponent(recipe.slug)}&variation=${encodeURIComponent(variation.slug)}`}
                              aria-label={t(ui, "calc_aria")}
                            >
                              <Calculator className="h-3.5 w-3.5" aria-hidden />
                              {t(ui, "calc_btn")}
                            </Link>
                          </Button>
                        </div>
                      </>
                    )}

                    <Button asChild variant="outline" size="sm" className="no-print w-full font-body text-xs font-semibold">
                      <Link href={`/recipes/${recipe.slug}`}>
                        {t(ui, "back_family")}
                        <Arrow className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                )}
              </Surface>
            </aside>
          )}

          {/* ---------------- Column 2: METHOD + RICH CONTENT + PRO NOTES ---------------- */}
          <div className="min-w-0 space-y-12 md:min-h-[80vh]">
            <div id="method" className="scroll-mt-32">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold sm:text-3xl">
                  {t(ui, "method_title")}
                </h2>
                <p className="mt-1.5 max-w-[60ch] text-sm leading-6 text-ink-soft">
                  {t(ui, "method_sub")}
                </p>
              </div>

              {/* live progress meter */}
              <Surface variant="raised-sm" className="flex w-full flex-col items-stretch gap-2 bg-cream px-4 py-3 sm:w-auto sm:min-w-[16rem]">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "text-ink-soft",
                      isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] uppercase tracking-widest",
                    )}
                  >
                    {t(ui, "step_label")}
                  </span>
                  <span dir="ltr" className="font-mono text-sm font-bold">
                    {localizeDigits(String(steps.done), isFa ? "fa" : "en")}/
                    {localizeDigits(String(steps.total), isFa ? "fa" : "en")}
                  </span>
                </div>
                <ProgressMeter
                  done={steps.done}
                  total={steps.total}
                  complete={checklistComplete}
                  label={isFa ? "پیشرفت مراحل اجرا" : "Method progress"}
                  valueText={
                    isFa
                      ? `${steps.done} از ${steps.total} مرحله`
                      : `${steps.done} of ${steps.total} steps`
                  }
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="mustard"
                    onClick={() => steps.setAll(true)}
                    disabled={checklistComplete || steps.total === 0}
                    aria-pressed={checklistComplete}
                    className="no-print min-h-10 font-body text-xs font-bold normal-case tracking-normal"
                  >
                    <CheckCheck className="h-4 w-4" aria-hidden />
                    {isFa ? "همهٔ مراحل را انجام دادم" : "I completed all steps"}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={steps.reset}
                    disabled={steps.done === 0}
                    aria-hidden={steps.done === 0}
                    tabIndex={steps.done === 0 ? -1 : 0}
                    aria-label={isFa ? "بازنشانی مراحل" : "Reset steps"}
                    title={isFa ? "بازنشانی مراحل" : "Reset steps"}
                    className={cn(
                      "no-print h-10 w-10 shrink-0 bg-cream text-ink hover:bg-mustard",
                      steps.done === 0 && "hidden",
                    )}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </Surface>
            </div>

            <ol className="mt-7 space-y-0">
              {stepRenderList.map(({ block, progressIdx }, i) => {
                if (block.locked) {
                  return (
                    <li key={i} className={cn("relative print-avoid-break", i < stepRenderList.length - 1 && "pb-5")}>
                      <StepSequenceConnector checked={false} isLast={i === stepRenderList.length - 1} />
                      <div className="relative z-10 flex items-center gap-2.5 sm:gap-3">
                        <span aria-hidden className="h-6 w-6 shrink-0 border-2 border-line bg-surface-dim shadow-hard-xs" />
                        <span dir="ltr" className="w-7 shrink-0 text-end font-mono text-xs font-bold text-ink-soft">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0 flex-1">
                          <LockedBlock
                            text={isFa ? block.text_fa : block.text_en}
                            level={block.access_level ?? "club"}
                            fromSlug={`${recipe.slug}/${variation.slug}`}
                            valueHint={isFa ? `گام تخصصی ${i + 1}` : `Pro step ${i + 1}`}
                          />
                        </div>
                      </div>
                    </li>
                  );
                }
                return (
                  <StepChecklistRow
                    key={i}
                    index={i}
                    text={isFa ? block.text_fa : block.text_en}
                    checked={steps.state[progressIdx] ?? false}
                    onToggle={() => steps.toggle(progressIdx)}
                    isLast={i === stepBlocks.length - 1}
                    sequence
                    timerMin={block.timer_min}
                    isFa={isFa}
                    proTip={block.is_pro_tip}
                    image={block.image}
                    checkLabel={t(ui, "check_aria")}
                  />
                );
              })}
            </ol>
            </div>

            {/* ---------------- T1 rich content inside Column 2 so sticky stays active ---------------- */}
            {hasRichContent && recipe && (
              <div id="details" aria-label="rich content" className="scroll-mt-32 border-t-2 border-line pt-10">
                <RecipeRichContent recipe={recipe} videoUrlOverride={variation.video_url} />
              </div>
            )}

            {/* ---------------- PRO NOTES inside Column 2 ---------------- */}
            {(variation.pro_notes || variation.pro_notes_locked) && (
              <div
                id={!hasRichContent ? "details" : undefined}
                aria-label={proNotesTitle}
                className="scroll-mt-32 border-t-2 border-line pt-10"
              >
                <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
                  {proNotesTitle}
                </h2>
                <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">
                  {proNotesSub}
                </p>

                {variation.pro_notes ? (
                  <div className="mt-8 max-w-3xl surface-raised-sm p-5 sm:p-6">
                    <Badge variant="mustard" size="xs" dir="ltr" className="font-pixel text-[9px] leading-normal">
                      STUDIO
                    </Badge>
                    <p className="mt-4 whitespace-pre-line leading-8 text-ink">
                      {isFa
                        ? variation.pro_notes.fa ?? variation.pro_notes.en
                        : variation.pro_notes.en ?? variation.pro_notes.fa}
                    </p>
                  </div>
                ) : (
                  <div className="mt-8 max-w-3xl">
                    <LockedBlock
                      variant="panel"
                      text={lockedProNotes}
                      level="pro"
                      fromSlug={`${recipe.slug}/${variation.slug}`}
                      valueHint={isFa ? "یادداشت حرفه‌ای و ترفندهای اجرا" : "Pro bench notes & execution tweaks"}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="no-print">
        <RecipeRelatedSections recipe={recipe} variation={variation} memberPlaylists={memberPlaylists} />
      </div>

      {/* ---------------- prev / next variation ---------------- */}
      {hasNav && (
        <nav aria-label={t(ui, "next_en")} className="no-print bg-surface-dim">
          <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-10 sm:grid-cols-2 sm:px-6 md:py-12">
            {[
              { variation: prevVariation, label: isFa ? ui.prev_fa : ui.prev_en },
              { variation: nextVariation, label: isFa ? ui.next_fa : ui.next_en },
            ].map(({ variation: navVar, label }) => (
              <Link
                key={`${label}-${navVar.slug}`}
                href={`/recipes/${recipe.slug}/${navVar.slug}`}
                className="group flex items-center justify-between gap-4 surface-raised p-5 hover-lift"
              >
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-ink-soft",
                      isFa ? "font-body text-xs font-semibold" : "font-mono text-[10px] uppercase tracking-widest",
                    )}
                  >
                    {label}
                  </p>
                  <p className="mt-1 truncate font-display text-lg font-bold group-hover:text-brand-deep">
                    {isFa ? navVar.name_fa : navVar.name_en}
                  </p>
                </div>
                <Arrow
                  className="h-5 w-5 shrink-0 text-ink-soft transition-colors group-hover:text-brand-deep"
                  aria-hidden
                />
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* ---------------- comments (R5a item 4) ---------------- */}
      <div id="comments" className="no-print scroll-mt-32">
        <CommentsSection contentType="variation" contentId={variation.id} />
      </div>

      {/* print-only footer — reference URL and batch note on paper copy */}
      <div className="print-only border-t-2 border-border px-6 py-3 text-xs text-ink-soft">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {isFa ? recipe.title_fa : recipe.title_en} — {isFa ? variation.name_fa : variation.name_en}
            {scale !== 1 ? ` (×${scale})` : ""}
          </span>
          <span dir="ltr" className="font-mono text-[9pt]">
            https://byte.food/recipes/{recipe.slug}/{variation.slug}
          </span>
        </div>
      </div>
    </div>
  );
}
