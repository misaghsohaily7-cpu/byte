"use client";
import { RecipeNutritionCard } from "@/components/recipe/recipe-nutrition";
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
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Calculator, CheckCheck, CookingPot, Copy, Heart, Printer, RotateCcw } from "lucide-react";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, formulaHydration, formulaTotalG, itemGrams, useContent } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { StepChecklistRow, StepSequenceConnector } from "@/components/retro/step-checklist-row";
import { CommentsSection } from "@/components/retro/comments-section";
import { LockedBlock } from "@/components/retro/locked-block";
import { SpecBadge } from "@/components/retro/spec-badge";
import { RecipeRichContent } from "@/components/retro/recipe-rich-content";
import { RecipeRelatedSections } from "@/components/recipe/recipe-related-sections";
import { ByteWordmark } from "@/components/brand/byte-wordmark";
import { ScaleMultiplier } from "@/components/retro/scale-multiplier";
import { useIngredientProgress, useStepProgress } from "@/hooks/use-step-progress";
import { defaultGuidedMode, guidedModeHref, guidedModeLabel } from "@/lib/cook/guided-mode";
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

/** one mono row of the ferment panel */
function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-line py-1.5 last:border-b-0">
      <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{label}</span>
      <span dir="ltr" className="font-mono text-xs font-bold text-ink">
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
 * Segmented pixel progress meter — one hard-edged cell per step,
 * filled with brand red (leaf when the checklist is complete).
 */
function ProgressMeter({ done, total, complete, label, valueText }: { done: number; total: number; complete: boolean; label: string; valueText: string }) {
  return (
    <div
      dir="ltr"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={valueText}
      aria-label={label}
      className="flex gap-0.5"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            "h-3 w-3 border border-ink transition-colors duration-150",
            i < done ? (complete ? "bg-leaf" : "bg-brand") : "bg-cream",
          )}
        />
      ))}
    </div>
  );
}

export function VariationScreen({
  slug,
  variation: variationSlug,
  computedNutrition,
}: {
  slug: string;
  variation: string;
  computedNutrition?: RecipeNutrition;
}) {
  const { formulaSalt, getIngredient, getVertical, getVariation } = useContent();
  const [displayUnit, setDisplayUnit] = useState<MeasureDisplayUnit>("mass");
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
    ? `این یادداشت‌های تخصصی دنیای ${vertical?.name_fa || "این دستور"} فقط برای اعضای BYTE STUDIO در دسترس است. با عضویت بازش کن.`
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
        <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_VARIATION</p>
        <RetroButton asChild tone="primary" className="mt-8 font-mono text-xs">
          <Link href={slug ? `/recipes/${slug}` : "/recipes"}>{t(familyUi, "back_all")}</Link>
        </RetroButton>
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
        <main className="flex flex-1 items-center justify-center bg-cream px-4 py-16">
          <AccessPaywall level={variation.access_level ?? recipe.access_level ?? "club"} isFa={isFa} />
        </main>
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

  const hasFermentationDetails = variation.fermentation.type !== "none" || variation.fermentation.time_h > 0 || variation.fermentation.temp_c > 0;
  const fermentLabel =
    variation.fermentation.type === "cold"
      ? t(familyUi, "ferment_cold")
      : variation.fermentation.type === "room"
        ? t(familyUi, "ferment_room")
        : variation.fermentation.type.toUpperCase();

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

  return (
    <div className="flex flex-1 flex-col">
      {/* print-only masthead — branded paper recipes */}
      <div className="hidden border-b-2 border-ink px-6 py-4 print:block">
        <div className="flex items-baseline justify-between gap-4">
          <ByteWordmark className="font-display text-xl font-black tracking-tight" />
          <p dir="ltr" className="font-mono text-[9pt] text-neutral-500">
            byte.food/recipes/{recipe.slug}/{variation.slug}
          </p>
        </div>
        <p className="mt-1 font-mono text-[8pt] uppercase tracking-widest text-neutral-500">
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
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto grid w-full max-w-6xl items-start gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_300px] md:py-14">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.kicker}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
                  color.chip,
                )}
              >
                {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : recipe.vertical}
              </span>
              {hasFermentationDetails && <span
                className={cn(
                  "border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest",
                  variation.fermentation.type === "cold" ? "bg-leaf-deep text-surface" : "bg-mustard text-ink-on-accent",
                )}
              >
                {fermentLabel}
              </span>}
            </div>

            <h1 className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl">
              {isFa ? variation.name_fa : variation.name_en}
            </h1>
            {variation.author && <AuthorBadge author={variation.author} />}
            <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">
              {t(ui, "family_label")}{" "}
              <Link
                href={`/recipes/${recipe.slug}`}
                className="font-bold text-ink underline decoration-brand decoration-2 underline-offset-4 hover:text-brand-deep"
              >
                {isFa ? recipe.title_fa : recipe.title_en}
              </Link>
            </p>

            {servingCount && <p className="mt-4 text-sm leading-7" dir={isFa ? "rtl" : "ltr"}>
              {isFa ? `خروجی: ${(servingCount * scale).toLocaleString("fa-IR")} سروینگ` : `Yield: ${servingCount * scale} servings`}
              {showFormulaCalculator && (variation.measure_mode ?? "bakers") === "bakers" && (isFa ? ` · هر سروینگ ${(formula.target.pieces * formula.target.weight_per_piece_g / servingCount).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} گرم از مواد خمیر` : ` · ${(formula.target.pieces * formula.target.weight_per_piece_g / servingCount).toFixed(1)} g dough ingredients per serving`)}
            </p>}
            {computedNutrition && <RecipeNutritionCard verticalColor={vertical?.color ?? "mustard"} lang={isFa ? "fa" : "en"} nutrition={{ ...computedNutrition, kcal: computedNutrition.kcal * scale, proteinG: computedNutrition.proteinG == null ? null : computedNutrition.proteinG * scale, carbsG: computedNutrition.carbsG == null ? null : computedNutrition.carbsG * scale, fatG: computedNutrition.fatG == null ? null : computedNutrition.fatG * scale, fiberG: computedNutrition.fiberG == null ? null : computedNutrition.fiberG * scale }} />}
            {showFormulaCalculator && <div className="mt-6 flex flex-wrap gap-2">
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

            <div className="no-print mt-7 flex flex-wrap items-center gap-4">
              <RetroButton asChild tone="primary" className="font-mono text-xs">
                <Link href={guidedModeHref(recipe.slug, variation.slug, defaultGuidedMode(recipe.vertical))}>
                  <CookingPot className="h-4 w-4" aria-hidden />
                  {guidedModeLabel(defaultGuidedMode(recipe.vertical), isFa)}
                </Link>
              </RetroButton>
              <RetroButton
                tone={saved ? "mustard" : "secondary"}
                onClick={(event) => onSave(event.currentTarget)}
                aria-pressed={saved}
                aria-label={t(familyUi, "save_aria")}
                className="font-mono text-xs"
              >
                <Heart className={cn("h-4 w-4", saved && "fill-current")} aria-hidden />
                {saved ? t(familyUi, "saved") : t(familyUi, "save")}
              </RetroButton>
              <RetroButton
                tone="primary"
                onClick={() => window.print()}
                aria-label={t(ui, "print_aria")}
                className="font-mono text-xs"
              >
                <Printer className="h-4 w-4" aria-hidden />
                {t(ui, "print")}
              </RetroButton>
            </div>
          </div>

          {/* FERMENT.SYS side panel */}
          <aside className="h-fit min-w-0 surface-raised-lg p-4">
            {hasFermentationDetails && <>
              <p className="font-pixel text-[9px] leading-relaxed text-ink">{ui.ferment_title_en}</p>
              <div className="mt-3 space-y-1.5">
                <SpecRow label="TIME" value={`${variation.fermentation.time_h}H`} />
                <SpecRow label="TEMP" value={`${variation.fermentation.temp_c}°C`} />
                <SpecRow label="TYPE" value={fermentLabel} />
                {showFormulaCalculator && <SpecRow
                  label={t(familyUi, "spec_target")}
                  value={`${formula.target.pieces}×${formula.target.weight_per_piece_g}G`}
                />}
              </div>

              {/* hydration meter — ASCII cells, the BYTE way */}
              {showFormulaCalculator && <div className="mt-4 border-t-2 border-line pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                    {t(familyUi, "spec_hyd")}
                  </span>
                  <span dir="ltr" className="font-mono text-xs font-bold">
                    {hydration.toFixed(0)}%
                  </span>
                </div>
                <div dir="ltr" className="mt-1.5 flex gap-0.5" aria-hidden>
                  {Array.from({ length: 10 }, (_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-3 w-3 border border-ink",
                        i < Math.round(hydration / 10) ? "bg-brand" : "bg-cream",
                      )}
                    />
                  ))}
                </div>
              </div>
              }</>}

            <p dir={isFa ? "rtl" : "ltr"} className={cn("break-words text-start text-xs leading-6 text-ink-soft", hasFermentationDetails && "mt-3 border-t-2 border-line pt-3")}>
              {t(familyUi, "source_label")}: <bdi dir="auto" className="[overflow-wrap:anywhere]">{variation.source}</bdi>
            </p>
          </aside>
        </div>
      </section>

      {/* ---------------- INGREDIENTS + FULL FORMULA ---------------- */}
      {showFormulaCalculator ? <section aria-label={t(ui, "formula_title")} className="border-b-2 border-ink bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_280px] md:py-14">
          <div className="min-w-0">
            
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {t(ui, "formula_title")}
            </h2>
            <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(ui, "formula_sub")}</p>

            {/* SCALE.SYS — batch multiplier; the control is screen-only, the
                scaled grams below it DO print (that's the point of scaling).
                UQM: baker's-math only — standard/ratio get a measure chip. */}
            {measureMode === "bakers" ? (
              <>
                {/* UX1 — the ONE scale multiplier (chips + free entry, ?x= sync) */}
                <ScaleMultiplier value={scale} onChange={setScale} className="mt-6 tool-card" />
                <div className="no-print mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p
                    dir="ltr"
                    className="font-mono text-[11px] font-bold tracking-wider text-ink"
                  >
                    YIELD: {piecesFmt}×{formula.target.weight_per_piece_g}G={scaledTotal.toFixed(0)}G
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                    {t(ui, "scale_note")}
                  </p>
                </div>
              </>
            ) : (
              <div className="no-print mt-6 flex flex-wrap items-center gap-3 surface-raised-sm px-4 py-3">
                {measureMode === "standard" ? (
                  <span
                    dir="ltr"
                    className="border-2 border-ink bg-cream px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
                  >
                    Σ {standardWeightText} {isFa ? "گرم" : "G"}
                  </span>
                ) : (
                  <span className="border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-[11px] font-bold uppercase">
                    {variation.ratio_label ?? (isFa ? "پارت" : "PARTS")}
                  </span>
                )}
              </div>
            )}

            <div className="mt-6 border-2 border-ink bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-bold">{isFa ? "مواد آماده" : "INGREDIENTS READY"}</span>
                  <span dir="ltr" className="font-mono text-xs font-bold">
                    {ingredientsProgress.done.toLocaleString(isFa ? "fa-IR" : "en-US")}/{ingredientsProgress.total.toLocaleString(isFa ? "fa-IR" : "en-US")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ProgressMeter done={ingredientsProgress.done} total={ingredientsProgress.total} complete={ingredientsComplete} label={isFa ? "آمادگی مواد لازم" : "Ingredient readiness"} valueText={isFa ? `${ingredientsProgress.done} از ${ingredientsProgress.total} ماده` : `${ingredientsProgress.done} of ${ingredientsProgress.total} ingredients`} />
                  <button
                    type="button"
                    onClick={() => ingredientsProgress.setAll(true)}
                    disabled={ingredientsComplete || ingredientsProgress.total === 0}
                    aria-pressed={ingredientsComplete}
                    className="no-print inline-flex min-h-9 items-center justify-center gap-1.5 border-2 border-ink bg-mustard px-2.5 text-xs font-bold text-ink shadow-hard-xs transition-transform active:translate-y-0.5 disabled:cursor-default disabled:opacity-70"
                  >
                    <CheckCheck className="h-4 w-4" aria-hidden />
                    {isFa ? "همهٔ مواد را دارم" : "I have all ingredients"}
                  </button>
                  <button
                    type="button"
                    onClick={ingredientsProgress.reset}
                    disabled={ingredientsProgress.done === 0}
                    aria-hidden={ingredientsProgress.done === 0}
                    tabIndex={ingredientsProgress.done === 0 ? -1 : 0}
                    aria-label={isFa ? "بازنشانی تیک مواد" : "Reset ingredient checks"}
                    title={isFa ? "بازنشانی تیک مواد" : "Reset ingredient checks"}
                    className={cn(
                      "no-print inline-flex h-8 w-8 shrink-0 items-center justify-center border-2 border-ink bg-cream text-ink shadow-hard-sm transition-colors hover:bg-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep",
                      ingredientsProgress.done === 0 && "invisible",
                    )}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
              {measureMode !== "ratio" && <div className="mt-4 border-t border-line pt-3">
                <MeasureUnitPicker value={displayUnit} onChange={setDisplayUnit} isFa={isFa} />
              </div>}
              <ol className="mt-4 space-y-0">
                {formula.items.map((item, index) => {
                  const ingredient = getIngredient(item.ingredient);
                  const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
                  const amount = formulaAmountDisplay(formula, item, measureMode, scale, displayUnit, ingredient, isFa);
                  return (
                    <StepChecklistRow
                      key={item.ingredient}
                      index={index}
                      text={name}
                      checked={ingredientsProgress.state[index] ?? false}
                      onToggle={() => ingredientsProgress.toggle(index)}
                      isLast={index === formula.items.length - 1}
                      checkLabel={isFa ? "علامت‌گذاری ماده" : "Check ingredient"}
                      endSlot={(
                        <span className="text-end">
                          <span dir={isFa ? "rtl" : "ltr"} className="block whitespace-nowrap font-mono text-xs font-bold text-ink">{amount.amount}</span>
                          {measureMode === "bakers" && (
                            <span dir="ltr" className="mt-0.5 block whitespace-nowrap font-mono text-[10px] text-ink-soft">
                              {item.bakers_pct.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}%{item.is_flour ? (isFa ? " · آرد پایه" : " · BASE FLOUR") : ""}
                            </span>
                          )}
                        </span>
                      )}
                    />
                  );
                })}
              </ol>
            </div>
          </div>

          {/* formula notes panel — UQM: HYD/SALT + dough-calc are baker's
              math; standard shows Σ weight, ratio shows the ratio label */}
          <aside className="h-fit space-y-5 surface-raised p-4 md:sticky md:top-24">
            <div>
              <div className="mt-3 space-y-1.5">
                <SpecRow
                  label={t(familyUi, "spec_target")}
                  value={
                    measureMode === "bakers"
                      ? `${piecesFmt}×${formula.target.weight_per_piece_g}G=${scaledTotal.toFixed(0)}G`
                      : `${piecesFmt}×${formula.target.weight_per_piece_g}G`
                  }
                />
                {measureMode === "bakers" ? (
                  <>
                    <SpecRow label={t(familyUi, "spec_hyd")} value={`${hydration.toFixed(1)}%`} />
                    <SpecRow label={t(familyUi, "spec_salt")} value={`${salt.toFixed(1)}%`} />
                  </>
                ) : measureMode === "standard" ? null : (
                  variation.ratio_label && (
                    <SpecRow label={isFa ? "نسبت" : "RATIO"} value={variation.ratio_label} />
                  )
                )}
              </div>
            </div>
            {measureMode === "bakers" && (
              <>
                <p className="border-t-2 border-line pt-3 font-mono text-[10px] leading-5 text-ink-soft">
                  ■ {t(ui, "flour_note")}
                </p>
                <RetroButton
                  tone="mustard"
                  onClick={onCopyFormula}
                  aria-label={t(ui, "copy_formula_aria")}
                  className="w-full font-mono text-[11px]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                  {t(ui, "copy_formula")}
                </RetroButton>
                {/* DOUGH.CALC deep link — this exact formula, preloaded */}
                <RetroButton asChild tone="secondary" className="w-full font-mono text-[11px]">
                  <Link
                    href={`/tools/dough?v=${recipe.slug}/${variation.slug}`}
                    aria-label={t(ui, "calc_aria")}
                  >
                    <Calculator className="h-3.5 w-3.5" aria-hidden />
                    {t(ui, "calc_btn")}
                  </Link>
                </RetroButton>
              </>
            )}
            <RetroButton asChild tone="secondary" className="w-full font-mono text-[11px]">
              <Link href={`/recipes/${recipe.slug}`}>
                {t(ui, "back_family")}
                <Arrow className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </RetroButton>
          </aside>
        </div>
      </section> : formula.items.length > 0 ? (
        <section aria-label={isFa ? "مواد لازم" : "Ingredients"} className="border-b-2 border-ink bg-surface-dim">
          <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 md:py-14">
            <h2 className="font-display text-2xl font-bold sm:text-3xl">
              {isFa ? "مواد لازم" : "Ingredients"}
            </h2>
            <div className="mt-6 border-2 border-ink bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-bold">{isFa ? "مواد آماده" : "INGREDIENTS READY"}</span>
                  <span dir="ltr" className="font-mono text-xs font-bold">
                    {ingredientsProgress.done.toLocaleString(isFa ? "fa-IR" : "en-US")}/{ingredientsProgress.total.toLocaleString(isFa ? "fa-IR" : "en-US")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ProgressMeter done={ingredientsProgress.done} total={ingredientsProgress.total} complete={ingredientsComplete} label={isFa ? "آمادگی مواد لازم" : "Ingredient readiness"} valueText={isFa ? `${ingredientsProgress.done} از ${ingredientsProgress.total} ماده` : `${ingredientsProgress.done} of ${ingredientsProgress.total} ingredients`} />
                  <button
                    type="button"
                    onClick={() => ingredientsProgress.setAll(true)}
                    disabled={ingredientsComplete || ingredientsProgress.total === 0}
                    aria-pressed={ingredientsComplete}
                    className="no-print inline-flex min-h-9 items-center justify-center gap-1.5 border-2 border-ink bg-mustard px-2.5 text-xs font-bold text-ink shadow-hard-xs transition-transform active:translate-y-0.5 disabled:cursor-default disabled:opacity-70"
                  >
                    <CheckCheck className="h-4 w-4" aria-hidden />
                    {isFa ? "همهٔ مواد را دارم" : "I have all ingredients"}
                  </button>
                  <button
                    type="button"
                    onClick={ingredientsProgress.reset}
                    disabled={ingredientsProgress.done === 0}
                    aria-hidden={ingredientsProgress.done === 0}
                    tabIndex={ingredientsProgress.done === 0 ? -1 : 0}
                    aria-label={isFa ? "بازنشانی تیک مواد" : "Reset ingredient checks"}
                    title={isFa ? "بازنشانی تیک مواد" : "Reset ingredient checks"}
                    className={cn(
                      "no-print inline-flex h-8 w-8 shrink-0 items-center justify-center border-2 border-ink bg-cream text-ink shadow-hard-sm transition-colors hover:bg-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep",
                      ingredientsProgress.done === 0 && "invisible",
                    )}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
              {measureMode !== "ratio" && <div className="mt-4 border-t border-line pt-3">
                <MeasureUnitPicker value={displayUnit} onChange={setDisplayUnit} isFa={isFa} />
              </div>}
              <ol className="mt-4 space-y-0">
              {formula.items.map((item, index) => {
                const ingredient = getIngredient(item.ingredient);
                const name = ingredient ? (isFa ? ingredient.name_fa : ingredient.name_en) : item.ingredient;
                const quantity = formulaAmountDisplay(formula, item, measureMode, scale, displayUnit, ingredient, isFa);
                return (
                  <StepChecklistRow
                    key={item.ingredient}
                    index={index}
                    text={name}
                    checked={ingredientsProgress.state[index] ?? false}
                    onToggle={() => ingredientsProgress.toggle(index)}
                    isLast={index === formula.items.length - 1}
                    checkLabel={isFa ? "علامت‌گذاری ماده" : "Check ingredient"}
                    endSlot={<span dir={isFa ? "rtl" : "ltr"} className="whitespace-nowrap font-mono text-xs font-bold">{quantity.amount}</span>}
                  />
                );
              })}
              </ol>
            </div>
          </div>
        </section>
      ) : null}

      {/* ---------------- METHOD timeline ---------------- */}
      <section aria-label={t(ui, "method_title")} className="border-b-2 border-ink bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
                {t(ui, "method_title")}
              </h2>
              <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">
                {t(ui, "method_sub")}
              </p>
            </div>

            {/* live progress meter */}
            <div className="flex flex-col items-start gap-1.5 border-2 border-ink bg-cream px-4 py-3 shadow-hard-sm sm:items-end">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                  {t(ui, "step_label")}
                </span>
                <span dir="ltr" className="font-mono text-sm font-bold">
                  {String(steps.done).padStart(2, "0")}/{String(steps.total).padStart(2, "0")}
                </span>
              </div>
              <ProgressMeter done={steps.done} total={steps.total} complete={checklistComplete} label={isFa ? "پیشرفت مراحل اجرا" : "Method progress"} valueText={isFa ? `${steps.done} از ${steps.total} مرحله` : `${steps.done} of ${steps.total} steps`} />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => steps.setAll(true)}
                  disabled={checklistComplete || steps.total === 0}
                  aria-pressed={checklistComplete}
                  className="no-print inline-flex min-h-9 items-center justify-center gap-1.5 border-2 border-ink bg-mustard px-2.5 text-xs font-bold text-ink shadow-hard-xs transition-transform active:translate-y-0.5 disabled:cursor-default disabled:opacity-70"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden />
                  {isFa ? "همهٔ مراحل را انجام دادم" : "I completed all steps"}
                </button>
                <button
                  type="button"
                  onClick={steps.reset}
                  disabled={steps.done === 0}
                  aria-hidden={steps.done === 0}
                  tabIndex={steps.done === 0 ? -1 : 0}
                  aria-label={isFa ? "بازنشانی مراحل" : "Reset steps"}
                  title={isFa ? "بازنشانی مراحل" : "Reset steps"}
                  className={cn(
                    "no-print inline-flex h-8 w-8 shrink-0 items-center justify-center border-2 border-ink bg-cream text-ink shadow-hard-sm transition-colors hover:bg-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep",
                    steps.done === 0 && "invisible",
                  )}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          <ol className="mt-10 space-y-0">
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
                        <LockedBlock text={isFa ? block.text_fa : block.text_en} level={block.access_level ?? "club"} />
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
      </section>

      {/* ---------------- T1 rich content (each section hides when empty) ----------------
          Shared family-level blocks: time chips, video, why-works, safety,
          care, schedule, FAQ. */}
      {recipe &&
        (recipe.rest_min != null ||
          recipe.video_url ||
          recipe.why_works_fa ||
          recipe.why_works_en ||
          recipe.safety_fa ||
          recipe.safety_en ||
          recipe.care ||
          (recipe.schedule && recipe.schedule.length > 0) ||
          (recipe.faq && recipe.faq.length > 0)) && (
          <section aria-label="rich content" className="border-b-2 border-ink bg-cream">
            <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
              <RecipeRichContent recipe={recipe} />
            </div>
          </section>
        )}

      {/* ---------------- PRO NOTES (BYTE STUDIO, R5b Phase 3) ----------------
          Rendered ONLY while gating is ON: members see the baker's notes,
          locked viewers see a server-sanitized lock block, gating OFF
          renders NOTHING here (pre-Club pages, byte for byte). */}
      {(variation.pro_notes || variation.pro_notes_locked) && (
        <section
          aria-label={proNotesTitle}
          className="border-b-2 border-ink bg-surface-dim"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {proNotesTitle}
            </h2>
            <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">
              {proNotesSub}
            </p>

            {variation.pro_notes ? (
              <div className="mt-8 max-w-3xl surface-raised-sm p-5 sm:p-6">
                <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-pixel text-[8px] leading-none text-ink-on-accent">
                  STUDIO
                </span>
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
                />
              </div>
            )}
          </div>
        </section>
      )}

      <div className="no-print">
        <RecipeRelatedSections recipe={recipe} variation={variation} />
      </div>

      {/* ---------------- prev / next variation ---------------- */}
      {hasNav && (
        <nav aria-label={t(ui, "next_en")} className="no-print bg-cream">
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
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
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
      <div className="no-print">
        <CommentsSection contentType="variation" contentId={variation.id} />
      </div>
    </div>
  );
}
