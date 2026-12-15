"use client";

/**
 * BYTE — CALCULATOR ENGINE (MEGA P3). The ONE client component behind
 * /tools/<slug>: every LIVE registry entry renders through here, driven by
 * its CalculatorDefinition + the server payload (src/lib/tools/calc-payload).
 * Math is dispatched through engine-math → the pinned pure libs, so the
 * numbers are structurally identical to the old per-tool clients.
 *
 * Fixed results order (UX1 contract, same everywhere):
 *   total read-out → ScaleMultiplier → RecipeJump → CalcResultGrid
 * Brew-ratio and pan-size kinds use compact, purpose-built read-outs;
 * dough and starter tools share the ingredient grid.
 *
 * Deep links: ?v=<recipe>/<variation> pre-selects (kept from the old
 * /tools/dough contract; /tools/dough now 307s here with its query).
 */

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Printer } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { setLiveTabTitle } from "@/components/system/tab-title";
import { UI } from "@/data/client";
import { ingredientLabel, PASTA_DOUGHS } from "@/lib/tools/dough-presets";
import {
  BREW_METHODS,
  defaultRatio,
  ratioControlRange,
  ratioLabel,
  recommendedRatioTrackRange,
  snapRatioToStep,
} from "@/lib/tools/coffee-presets";
import type { CoffeeInputType } from "@/lib/tools/coffee-math";
import { buildRecipeHref, type ResolvedPizzaFamily } from "@/lib/tools/dough-source";
import { formatWeightIn, gramsToOz, ozToGrams } from "@/lib/tools/dough-math";
import { logToolUse } from "@/lib/kitchen-activity";
import { runEngine, type EngineOutcome } from "@/lib/tools/engine-math";
import { STARTER_FEED_RATIOS } from "@/lib/tools/starter-feed-math";
import { PAN_SIZES, type PanShape, type PanSize } from "@/lib/tools/pan-size-math";
import type {
  CalcPayload,
  ScheduleRecipePayload,
  ScalerRecipePayload,
} from "@/lib/tools/calc-payload";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { CalcResultGrid } from "@/components/retro/calc-result-grid";
import { SectionActionLink } from "@/components/retro/action-link";
import { RecipeJump } from "@/components/retro/recipe-jump";
import { ScaleMultiplier } from "@/components/retro/scale-multiplier";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";

const SpecializedToolCalculator = dynamic(
  () => import("@/components/retro/specialized-tool-calculator").then((m) => m.SpecializedToolCalculator),
);
const AdvancedToolCalculator = dynamic(
  () => import("@/components/retro/advanced-tool-calculator").then((m) => m.AdvancedToolCalculator),
);
import { Switch } from "@/components/ui/switch";
import { FieldSelect } from "@/components/ui/field-select";
import { Input } from "@/components/ui/input";
import { SegmentedTabs } from "@/components/ui/tabs";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { CalculatorCollectionNav } from "@/components/retro/calculator-collection-nav";
import { localizeDigits } from "@/lib/design/numbers";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { formatRecipeDuration } from "@/lib/recipe-family-summary";
import type { ScheduleStageKind } from "@/lib/tools/schedule-planner-math";
import type { BrineBasis } from "@/lib/tools/brine-math";
import type { YeastConversionConvention, YeastType } from "@/lib/tools/yeast-conversion-math";
import type { OvenTemperatureUnit } from "@/lib/tools/oven-temperature-math";
import type { DoughTemperatureUnit } from "@/lib/tools/dough-temperature-math";
import type { IceWaterUnit } from "@/lib/tools/ice-water-math";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const TOTAL_G_FALLBACK = 250;

const FA_SCHEDULE_DT = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const EN_SCHEDULE_DT = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatScheduleDateTime(timestamp: number, isFa: boolean): string {
  return (isFa ? FA_SCHEDULE_DT : EN_SCHEDULE_DT).format(new Date(timestamp));
}

function scheduleStageLabel(kind: ScheduleStageKind, isFa: boolean, fermentationType = ""): string {
  if (kind === "prep") return isFa ? "آماده‌سازی" : "Preparation";
  if (kind === "fermentation") {
    if (fermentationType === "cold") return isFa ? "تخمیر سرد" : "Cold fermentation";
    if (fermentationType === "room") return isFa ? "تخمیر در دمای محیط" : "Room-temperature fermentation";
    return isFa ? "تخمیر" : "Fermentation";
  }
  if (kind === "cook") return isFa ? "پخت" : "Cooking";
  if (kind === "rest") return isFa ? "استراحت و خنک‌شدن" : "Rest and cooling";
  return isFa ? "حاشیهٔ اطمینان" : "Time buffer";
}

function brineBasisLabel(basis: BrineBasis, isFa: boolean): string {
  if (basis === "water") return isFa ? "وزن آب" : "Water weight";
  if (basis === "produce") return isFa ? "وزن سبزی یا میوه" : "Produce weight";
  return isFa ? "وزن آب و سبزی یا میوه" : "Water + produce weight";
}

function yeastTypeLabel(type: YeastType, isFa: boolean): string {
  if (type === "fresh") return isFa ? "مخمر تازهٔ قالبی" : "Fresh cake yeast";
  if (type === "active-dry") return isFa ? "مخمر خشک فعال" : "Active dry yeast";
  return isFa ? "مخمر خشک فوری" : "Instant dry yeast";
}

export function CalculatorEngine(props: {
  def: CalculatorDefinition;
  payload: CalcPayload;
}) {
  const { def } = props;
  useEffect(() => {
    setLiveTabTitle({
      fa: `${def.nameFa} | ${def.metaEn}`,
      en: `${def.nameEn} | ${def.metaEn}`,
    });
    return () => setLiveTabTitle(null);
  }, [def.nameEn, def.nameFa, def.metaEn]);
  if (
    def.mathKind === "unit-converter" ||
    def.mathKind === "ingredient-yield" ||
    def.mathKind === "beverage-batch" ||
    def.mathKind === "coffee-extraction" ||
    def.mathKind === "nutrition-from-ingredients" ||
    def.mathKind === "pan-size"
  ) {
    return <AdvancedToolCalculator def={def} payload={props.payload} />;
  }
  if (
    def.mathKind === "nutrition-serving" ||
    def.mathKind === "ingredient-serving" ||
    def.mathKind === "coffee-timer" ||
    def.mathKind === "syrup-dilution"
  ) {
    return <SpecializedToolCalculator def={def} />;
  }

  return <GeneralCalculatorEngine {...props} />;
}

function GeneralCalculatorEngine({
  def,
  payload,
}: {
  def: CalculatorDefinition;
  payload: CalcPayload;
}) {
  const { isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;
  const searchParams = useSearchParams();

  useEffect(() => {
    logToolUse(def.slug);
  }, [def.slug]);

  /* ---------------- resolve the selection ---------------- */
  const families = payload.shape === "families" ? payload.families : [];
  const scalerRecipes = payload.shape === "scalable" ? payload.recipes : [];
  const related = payload.shape === "related" ? payload.related : [];
  const scheduleRecipes = payload.shape === "schedule-recipes" ? payload.recipes : [];

  /* ?v=<recipe>/<variation> deep links (the old /tools/dough contract,
     forwarded by the 307 stub) become the INITIAL selection — a plain
     derivation consumed ONLY by the useState initializers below (React
     ignores init values after mount; the tiny scan per render is fine),
     so no effect-driven setState cascade. */
  const preselect = (() => {
    const recipeParam = searchParams?.get("recipe")?.trim() ?? "";
    const variationParam = searchParams?.get("variation")?.trim() ?? "";
    const v = searchParams?.get("v") ?? null;
    const [fallbackRecipe = "", fallbackVariation = ""] = v ? v.split("/") : [];
    const recipeSlug = recipeParam || fallbackRecipe;
    const variationSlug = variationParam || fallbackVariation;
    if (!recipeSlug || !variationSlug) return null;
    if (def.selection.shape === "family-variant") {
      const f = families.find((x) => x.recipeSlug === recipeSlug);
      const want = f?.variants.find((x) => x.variationSlug === variationSlug);
      return f && want ? { familyKey: f.key, variantKey: want.key } : null;
    }
    if (def.selection.shape === "db-families") {
      const r = scalerRecipes.find((x) => x.slug === recipeSlug);
      return r && r.variations.some((x) => x.slug === variationSlug)
        ? { presetKey: r.slug, variantKey: variationSlug }
        : null;
    }
    return null;
  })();

  /* ---------------- selection state (per selection.shape) ------------- */
  const [familyKey, setFamilyKey] = useState(preselect?.familyKey ?? "");
  const [variantKey, setVariantKey] = useState(preselect?.variantKey ?? ""); // "" = auto-pick first
  const [presetKey, setPresetKey] = useState(
    () =>
      preselect?.presetKey ??
      (def.selection.shape === "flat" && def.selection.flat === "brew" ? BREW_METHODS[0].key : ""),
  );

  /* ---------------- inputs / toggles ---------------- */
  const countDef = def.inputs.find((i) => i.kind === "count");
  const weightDef = def.inputs.find((i) => i.kind === "weight") ?? def.inputs[def.inputs.length - 1];
  const [countDraft, setCountDraft] = useState(String(countDef?.defaultValue ?? 1));
  const [weightDraft, setWeightDraft] = useState(String(weightDef?.defaultValue ?? TOTAL_G_FALLBACK));
  const [unit, setUnit] = useState<"g" | "oz">("g");
  const [showPct, setShowPct] = useState(false); // bakers %/ratio sub-line
  const [factor, setFactor] = useState(1);
  const [committed, setCommitted] = useState({
    a: countDef?.defaultValue ?? 1, // count / servings / brew amount
    b: weightDef?.defaultValue ?? TOTAL_G_FALLBACK, // weight input, grams
  });
  /* brew extras */
  const [direction, setDirection] = useState<CoffeeInputType>("coffee");
  const [starterRatioKey, setStarterRatioKey] = useState(STARTER_FEED_RATIOS[0].key);
  const [panShape, setPanShape] = useState<PanShape>("round");
  const [panFromKey, setPanFromKey] = useState("23");
  const [panToKey, setPanToKey] = useState("25");
  const [scheduleRecipeSlug, setScheduleRecipeSlug] = useState(() => scheduleRecipes[0]?.slug ?? "");
  const [scheduleVariationSlug, setScheduleVariationSlug] = useState(() => scheduleRecipes[0]?.variations[0]?.slug ?? "");
  const [scheduleServeAt, setScheduleServeAt] = useState("");
  const [scheduleBufferMin, setScheduleBufferMin] = useState(15);
  const [scheduleRestPlacement, setScheduleRestPlacement] = useState<"before-cook" | "after-cook">("after-cook");
  const [brineBasis, setBrineBasis] = useState<BrineBasis>("water");
  const [brineWaterDraft, setBrineWaterDraft] = useState("1000");
  const [brineProduceDraft, setBrineProduceDraft] = useState("1000");
  const [brinePercentDraft, setBrinePercentDraft] = useState("");
  const [yeastAmountDraft, setYeastAmountDraft] = useState("7");
  const [yeastFrom, setYeastFrom] = useState<YeastType>("instant");
  const [yeastTo, setYeastTo] = useState<YeastType>("fresh");
  const [yeastConvention, setYeastConvention] = useState<YeastConversionConvention>("home");
  const [hydrationFlourDraft, setHydrationFlourDraft] = useState("500");
  const [hydrationLiquidDraft, setHydrationLiquidDraft] = useState("300");
  const [hydrationTargetDraft, setHydrationTargetDraft] = useState("65");
  const [ovenTemperatureDraft, setOvenTemperatureDraft] = useState("180");
  const [ovenTemperatureUnit, setOvenTemperatureUnit] = useState<OvenTemperatureUnit>("c");
  const [doughTempUnit, setDoughTempUnit] = useState<DoughTemperatureUnit>("c");
  const [doughTempDraft, setDoughTempDraft] = useState({
    target: "26",
    room: "22",
    flour: "21",
    friction: "12",
    preferment: "24",
  });
  const [includePrefermentTemp, setIncludePrefermentTemp] = useState(false);
  const [iceWaterUnit, setIceWaterUnit] = useState<IceWaterUnit>(() => searchParams?.get("unit") === "f" ? "f" : "c");
  const [iceWaterDraft, setIceWaterDraft] = useState(() => ({
    totalWater: "1000",
    tap: searchParams?.get("unit") === "f" ? "77" : "25",
    target: searchParams?.get("targetTemperature") ?? (searchParams?.get("unit") === "f" ? "50" : "10"),
  }));
  const [ratioRaw, setRatioRaw] = useState(() => {
    const m = BREW_METHODS[0];
    return def.mathKind === "brew-ratio" ? defaultRatio(m) : 1;
  });

  const family: ResolvedPizzaFamily | undefined = def.selection.shape === "family-variant"
    ? families.find((f) => f.key === familyKey)
    : undefined;
  const variant = family
    ? family.variants.find((v) => v.key === variantKey) ?? family.variants[0]
    : undefined;

  const recipe: ScalerRecipePayload | undefined = def.selection.shape === "db-families"
    ? scalerRecipes.find((r) => r.slug === presetKey)
    : undefined;
  const scalerVariation = recipe
    ? recipe.variations.find((v) => v.slug === variantKey) ?? recipe.variations[0]
    : undefined;

  const pastaPreset = def.selection.shape === "flat" && def.selection.flat === "pasta"
    ? PASTA_DOUGHS.find((p) => p.key === presetKey)
    : undefined;

  const brewMethod = def.selection.shape === "flat" && def.selection.flat === "brew"
    ? BREW_METHODS.find((m) => m.key === presetKey) ?? BREW_METHODS[0]
    : undefined;
  const starterRatio = STARTER_FEED_RATIOS.find((ratio) => ratio.key === starterRatioKey) ?? STARTER_FEED_RATIOS[0];
  const availablePanSizes = PAN_SIZES[panShape];
  const panFrom = availablePanSizes.find((pan) => pan.key === panFromKey) ?? availablePanSizes[0];
  const panTo = availablePanSizes.find((pan) => pan.key === panToKey) ?? availablePanSizes[1] ?? availablePanSizes[0];
  const scheduleRecipe: ScheduleRecipePayload | undefined = scheduleRecipes.find((item) => item.slug === scheduleRecipeSlug);
  const scheduleVariation = scheduleRecipe?.variations.find((item) => item.slug === scheduleVariationSlug)
    ?? scheduleRecipe?.variations[0];
  const [recommendedMin, recommendedMax] = brewMethod?.ratioRange ?? [1, 1];
  const ratioControl = brewMethod ? ratioControlRange(brewMethod) : { min: 1, max: 1, step: 1 };
  const ratio = clamp(ratioRaw, ratioControl.min, ratioControl.max);
  const recommendedTrackRange = brewMethod
    ? recommendedRatioTrackRange(brewMethod, ratioControl)
    : [0, 100] as [number, number];
  const ratioTrackStyle = {
    background: `linear-gradient(to right, var(--color-surface-dim) 0%, var(--color-surface-dim) ${recommendedTrackRange[0]}%, var(--color-mustard) ${recommendedTrackRange[0]}%, var(--color-mustard) ${recommendedTrackRange[1]}%, var(--color-surface-dim) ${recommendedTrackRange[1]}%, var(--color-surface-dim) 100%)`,
  };

  /* ---------------- live recompute (same 200 ms debounce) ------------- */
  useEffect(() => {
    const id = setTimeout(() => {
      if (countDef) {
        const n = clamp(Math.round(Number(countDraft) || 1), countDef.min, countDef.max);
        setCommitted((c) => ({ ...c, a: n }));
      }
      const raw = Number(weightDraft.replace(",", ".")) || 0;
      const grams = unit === "g" ? raw : ozToGrams(raw);
      const b =
        def.mathKind === "brew-ratio" ? grams : clamp(grams, weightDef?.min ?? 0, weightDef?.max ?? 100000);
      if (countDef) setCommitted((c) => ({ ...c, b }));
      else setCommitted({ a: b, b }); // brew: single amount input
    }, 200);
    return () => clearTimeout(id);
  }, [countDraft, weightDraft, unit, countDef, weightDef, def.mathKind]);

  function toggleUnit() {
    const next = unit === "g" ? "oz" : "g";
    const raw = Number(weightDraft.replace(",", "."));
    if (raw > 0) {
      setWeightDraft(next === "oz" ? gramsToOz(raw).toFixed(1) : ozToGrams(raw).toFixed(0));
    }
    setUnit(next);
  }

  /* ---------------- dispatch ---------------- */
  const outcome: EngineOutcome | null = useMemo(() => {
    if (def.mathKind === "bakers") {
      if (def.selection.shape === "family-variant") {
        if (!variant) return null;
        return runEngine({
          mathKind: "bakers",
          rows: variant.rows.map((r) => ({
            key: r.key,
            pct: r.pct,
            isFlour: r.isFlour,
            nameFa: r.nameFa || undefined,
            nameEn: r.nameEn || undefined,
          })),
          count: committed.a,
          weightG: committed.b,
          factor,
        });
      }
      if (!recipe || !scalerVariation) return null;
      return runEngine({
        mathKind: "bakers",
        scaledRows: scalerVariation.rows,
        scaled: {
          titleFa: recipe.titleFa,
          titleEn: recipe.titleEn,
          variationNameFa: scalerVariation.nameFa,
          variationNameEn: scalerVariation.nameEn,
        },
        count: committed.a,
        weightG: committed.b,
        factor,
      });
    }
    if (def.mathKind === "flour-ratio") {
      if (!pastaPreset) return null;
      return runEngine({
        mathKind: "flour-ratio",
        preset: pastaPreset,
        count: committed.a,
        weightG: committed.b,
        factor,
      });
    }
    if (def.mathKind === "starter-feed") {
      return runEngine({
        mathKind: "starter-feed",
        totalG: committed.a,
        ratio: starterRatio,
      });
    }
    if (def.mathKind === "pan-size") {
      return runEngine({ mathKind: "pan-size", shape: panShape, from: panFrom, to: panTo });
    }
    if (def.mathKind === "schedule-planner") {
      if (!scheduleRecipe || !scheduleVariation || !scheduleServeAt) return null;
      const serveAtMs = new Date(scheduleServeAt).getTime();
      if (!Number.isFinite(serveAtMs)) return null;
      return runEngine({
        mathKind: "schedule-planner",
        prepMin: scheduleRecipe.prepMin,
        fermentationMin: scheduleVariation.fermentationMin,
        cookMin: scheduleRecipe.cookMin,
        restMin: scheduleRecipe.restMin,
        restPlacement: scheduleRestPlacement,
        bufferMin: scheduleBufferMin,
        serveAtMs,
      });
    }
    if (def.mathKind === "brine-percent") {
      const percent = Number(brinePercentDraft.replace(",", "."));
      const waterG = Number(brineWaterDraft.replace(",", ".")) || 0;
      const produceG = Number(brineProduceDraft.replace(",", ".")) || 0;
      if (!brinePercentDraft || !Number.isFinite(percent)) return null;
      return runEngine({ mathKind: "brine-percent", basis: brineBasis, waterG, produceG, percent });
    }
    if (def.mathKind === "yeast-conversion") {
      const amountG = Number(yeastAmountDraft.replace(",", "."));
      if (!Number.isFinite(amountG) || amountG <= 0) return null;
      return runEngine({
        mathKind: "yeast-conversion",
        amountG,
        from: yeastFrom,
        to: yeastTo,
        convention: yeastConvention,
      });
    }
    if (def.mathKind === "hydration-adjuster") {
      const flourG = Number(hydrationFlourDraft.replace(",", "."));
      const currentLiquidG = Number(hydrationLiquidDraft.replace(",", "."));
      const targetHydrationPct = Number(hydrationTargetDraft.replace(",", "."));
      if (!Number.isFinite(flourG) || !Number.isFinite(currentLiquidG) || !Number.isFinite(targetHydrationPct)) return null;
      return runEngine({ mathKind: "hydration-adjuster", flourG, currentLiquidG, targetHydrationPct });
    }
    if (def.mathKind === "oven-temperature") {
      const value = Number(ovenTemperatureDraft.replace(",", "."));
      if (!Number.isFinite(value)) return null;
      return runEngine({ mathKind: "oven-temperature", value, from: ovenTemperatureUnit });
    }
    if (def.mathKind === "dough-temperature") {
      const parse = (value: string) => Number(value.replace(",", "."));
      const draftsToCheck = [doughTempDraft.target, doughTempDraft.room, doughTempDraft.flour, doughTempDraft.friction, ...(includePrefermentTemp ? [doughTempDraft.preferment] : [])];
      if (draftsToCheck.some((value) => value.trim() === "")) return null;
      const targetDoughTemp = parse(doughTempDraft.target);
      const roomTemp = parse(doughTempDraft.room);
      const flourTemp = parse(doughTempDraft.flour);
      const frictionFactor = parse(doughTempDraft.friction);
      const prefermentTemp = includePrefermentTemp ? parse(doughTempDraft.preferment) : undefined;
      const values = [targetDoughTemp, roomTemp, flourTemp, frictionFactor, ...(prefermentTemp === undefined ? [] : [prefermentTemp])];
      if (!values.every(Number.isFinite)) return null;
      return runEngine({ mathKind: "dough-temperature", targetDoughTemp, roomTemp, flourTemp, frictionFactor, prefermentTemp, unit: doughTempUnit });
    }
    if (def.mathKind === "ice-water") {
      const parse = (value: string) => Number(value.replace(",", "."));
      const drafts = [iceWaterDraft.totalWater, iceWaterDraft.tap, iceWaterDraft.target];
      if (drafts.some((value) => value.trim() === "")) return null;
      const totalWaterG = parse(iceWaterDraft.totalWater);
      const tapTemperature = parse(iceWaterDraft.tap);
      const targetTemperature = parse(iceWaterDraft.target);
      if (![totalWaterG, tapTemperature, targetTemperature].every(Number.isFinite)) return null;
      return runEngine({ mathKind: "ice-water", totalWaterG, tapTemperature, targetTemperature, unit: iceWaterUnit });
    }
    if (!brewMethod) return null;
    return runEngine({
      mathKind: "brew-ratio",
      method: brewMethod,
      ratio,
      direction,
      amountG: committed.a,
      factor,
    });
  }, [def, variant, recipe, scalerVariation, pastaPreset, brewMethod, ratio, direction, committed, factor, starterRatio, panShape, panFrom, panTo, scheduleRecipe, scheduleVariation, scheduleServeAt, scheduleBufferMin, scheduleRestPlacement, brineBasis, brineWaterDraft, brineProduceDraft, brinePercentDraft, yeastAmountDraft, yeastFrom, yeastTo, yeastConvention, hydrationFlourDraft, hydrationLiquidDraft, hydrationTargetDraft, ovenTemperatureDraft, ovenTemperatureUnit, doughTempDraft, includePrefermentTemp, doughTempUnit, iceWaterDraft, iceWaterUnit]);

  /* ---------------- jump ---------------- */
  const jump = useMemo(() => {
    if (def.recipeJump === "none") return null;
    if (def.recipeJump === "db-variant" && family && variant) {
      const href = buildRecipeHref(family, variant);
      return href
        ? {
            href,
            slug: family.recipeSlug!,
            titleFa: family.recipeTitleFa ?? family.name.fa,
            titleEn: family.recipeTitleEn ?? family.name.en,
            note: "از دستور رسمی / FROM RECIPE",
          }
        : null;
    }
    if (def.recipeJump === "selected" && recipe && scalerVariation) {
      return {
        href: `/recipes/${recipe.slug}/${scalerVariation.slug}`,
        slug: recipe.slug,
        titleFa: recipe.titleFa,
        titleEn: recipe.titleEn,
        note: "دستور انتخاب‌شده / SELECTED RECIPE",
      };
    }
    if (def.recipeJump === "preset-slug") {
      const slug = pastaPreset?.recipeSlug ?? brewMethod?.recipeSlug;
      if (!slug) return null;
      const nameFa = pastaPreset?.name.fa ?? brewMethod?.name.fa ?? "";
      const nameEn = pastaPreset?.name.en ?? brewMethod?.name.en ?? "";
      return {
        href: `/recipes/${slug}`,
        slug,
        titleFa: brewMethod?.recipeTitleFa ?? nameFa,
        titleEn: brewMethod?.recipeTitleEn ?? nameEn,
        note: "دستور کامل / FULL RECIPE",
      };
    }
    return null;
  }, [def, family, variant, recipe, scalerVariation, pastaPreset, brewMethod]);

  /* ---------------- selection labels ---------------- */
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const selectedLabel = family
    ? `${isFa ? family.name.fa : family.name.en}${
        family.variants.length > 1 && variant ? ` · ${isFa ? variant.name.fa : variant.name.en}` : ""
      }`
    : recipe && scalerVariation
      ? `${isFa ? recipe.titleFa : recipe.titleEn}${
          recipe.variations.length > 1 ? ` · ${isFa ? scalerVariation.nameFa : scalerVariation.nameEn}` : ""
        }`
      : pastaPreset
        ? isFa
          ? pastaPreset.name.fa
          : pastaPreset.name.en
        : brewMethod
          ? isFa
            ? brewMethod.name.fa
            : brewMethod.name.en
          : scheduleRecipe && scheduleVariation
            ? `${isFa ? scheduleRecipe.titleFa : scheduleRecipe.titleEn} · ${isFa ? scheduleVariation.nameFa : scheduleVariation.nameEn}`
          : def.mathKind === "starter-feed"
            ? starterRatio.key
            : "";

  const emptyPixel =
    def.selection.shape === "family-variant"
      ? "PICK.A.FAMILY"
      : def.selection.shape === "db-families"
        ? scalerRecipes.length === 0
          ? "NO.SCALABLE.RECIPES"
          : "PICK.A.RECIPE"
        : def.selection.shape === "schedule-recipes"
          ? scheduleRecipes.length === 0 ? "NO.PUBLIC.RECIPES" : "SET.SERVE.TIME"
        : def.mathKind === "brine-percent"
          ? "SET.SALT.PERCENT"
          : def.mathKind === "yeast-conversion"
            ? "ENTER.YEAST.WEIGHT"
          : def.mathKind === "hydration-adjuster"
            ? "SET.HYDRATION"
          : def.mathKind === "oven-temperature"
            ? "SET.OVEN.TEMPERATURE"
          : def.mathKind === "dough-temperature"
            ? "SET.DOUGH.TEMPERATURE"
          : def.mathKind === "ice-water"
            ? "SET.ICE.WATER.TEMPERATURE"
          : "PICK.A.DOUGH";
  const emptyText =
    def.selection.shape === "family-variant"
      ? isFa
        ? "یک نوع خمیر انتخاب کنید"
        : "Select a dough family to compute"
      : def.selection.shape === "db-families"
        ? scalerRecipes.length === 0
          ? isFa
            ? "هنوز دستور نانی با فرمول درصد نان‌وا نیست"
            : "No bread recipe with a baker's-mode formula yet"
        : isFa
            ? "یک دستور نان انتخاب کنید"
            : "Select a bread recipe to scale"
        : def.selection.shape === "standalone"
          ? def.mathKind === "brine-percent"
            ? isFa ? "مبنای درصد و وزن‌ها را وارد کنید" : "Enter the percentage basis and weights"
            : def.mathKind === "yeast-conversion"
              ? isFa ? "وزن مخمر را به گرم وارد کنید" : "Enter a yeast weight in grams"
            : def.mathKind === "hydration-adjuster"
              ? isFa ? "وزن آرد، مایع فعلی و درصد هدف را وارد کنید" : "Enter flour, current liquid, and target hydration"
            : def.mathKind === "oven-temperature"
              ? isFa ? "دمای فر را وارد کنید" : "Enter an oven temperature"
            : def.mathKind === "dough-temperature"
              ? isFa ? "دمای خمیر، آرد، محیط و اصطکاک را وارد کنید" : "Enter dough, flour, room, and friction temperatures"
            : def.mathKind === "ice-water"
              ? isFa ? "وزن آب و دماهای آب شیر و هدف را وارد کنید" : "Enter the total water and tap and target temperatures"
            : isFa ? "وزن و نسبت را وارد کنید" : "Enter a target weight and ratio"
        : def.selection.shape === "schedule-recipes"
          ? scheduleRecipes.length === 0
            ? isFa ? "دستور منتشرشده‌ای برای برنامه‌ریزی نیست" : "No published recipes are available to plan"
            : isFa ? "دستور و ساعت سرو را انتخاب کنید" : "Choose a recipe and serving time"
          : isFa
            ? "یک نوع خمیر انتخاب کنید"
            : "Select a dough type to compute";

  /* weight-input HTML bounds (oz display mirrors the gram window) */
  const wMin = unit === "g" ? weightDef?.min ?? 0 : Math.round(gramsToOz(weightDef?.min ?? 0) * 10) / 10;
  const wMax = unit === "g" ? weightDef?.max ?? 0 : Math.round(gramsToOz(weightDef?.max ?? 0) * 10) / 10;

  return (
    <div className="tool-page flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.title_fa : ui.title_en, to: "/tools" }, { label: isFa ? def.nameFa : def.nameEn }]} />
      <ToolPrintStyle />

      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <CalculatorCollectionNav def={def} isFa={isFa} />
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {isFa ? def.nameFa : def.nameEn}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{isFa ? def.descFa : def.descEn}</p>
        </div>
      </section>

      {/* ---------------- calculator ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[340px_1fr] md:py-14">
          {/* inputs */}
          <Surface variant="raised" className="h-fit space-y-5 border-2 border-border p-5 shadow-shadow md:sticky md:top-[calc(var(--site-header-h)+1rem)]">
            <p className="font-pixel text-[9px] leading-relaxed text-ink">{isFa ? "ورودی‌ها" : "INPUTS"}</p>

            {/* family / recipe select */}
            {def.selection.shape === "family-variant" && (
              <div className="space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نوع خمیر" : "Dough family"}
                </span>
                <FieldSelect
                  dir={isFa ? "rtl" : "ltr"}
                  ariaLabel={isFa ? "نوع خمیر" : "Dough family"}
                  value={familyKey}
                  onValueChange={(next) => {
                    setFamilyKey(next);
                    setVariantKey(""); // new family → auto-pick its first variant
                  }}
                  options={[
                    { value: "", label: isFa ? "— انتخاب کنید —" : "— SELECT —" },
                    ...families.map((f) => ({ value: f.key, label: isFa ? f.name.fa : f.name.en })),
                  ]}
                />
              </div>
            )}
            {def.selection.shape === "db-families" && (
              <div className="space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "دستور نان" : "Bread recipe"}
                </span>
                <FieldSelect
                  dir={isFa ? "rtl" : "ltr"}
                  ariaLabel={isFa ? "دستور نان" : "Bread recipe"}
                  value={presetKey}
                  onValueChange={(next) => {
                    setPresetKey(next);
                    setVariantKey(""); // new recipe → auto-pick its first variation
                  }}
                  options={[
                    { value: "", label: isFa ? "— انتخاب کنید —" : "— SELECT —" },
                    ...scalerRecipes.map((r) => ({ value: r.slug, label: isFa ? r.titleFa : r.titleEn })),
                  ]}
                />
              </div>
            )}
            {def.selection.shape === "flat" && brewMethod && (
              <div className="space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "روش دم‌آوری" : "Brew method"}
                </span>
                <FieldSelect
                  dir={isFa ? "rtl" : "ltr"}
                  ariaLabel={isFa ? "روش دم‌آوری" : "Brew method"}
                  value={presetKey}
                  onValueChange={(nextKey) => {
                    setPresetKey(nextKey);
                    const next = BREW_METHODS.find((m) => m.key === nextKey);
                    if (next) setRatioRaw(defaultRatio(next));
                  }}
                  options={BREW_METHODS.map((m) => ({ value: m.key, label: isFa ? m.name.fa : m.name.en }))}
                />
              </div>
            )}
            {def.selection.shape === "flat" && !brewMethod && (
              <div className="space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نوع خمیر" : "Dough type"}
                </span>
                <FieldSelect
                  dir={isFa ? "rtl" : "ltr"}
                  ariaLabel={isFa ? "نوع خمیر" : "Dough type"}
                  value={presetKey}
                  onValueChange={setPresetKey}
                  options={[
                    { value: "", label: isFa ? "— انتخاب کنید —" : "— SELECT —" },
                    ...PASTA_DOUGHS.map((p) => ({ value: p.key, label: isFa ? p.name.fa : p.name.en })),
                  ]}
                />
              </div>
            )}

            {def.selection.shape === "schedule-recipes" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "دستور پخت" : "RECIPE"}
                  </span>
                  <FieldSelect
                    dir={isFa ? "rtl" : "ltr"}
                    ariaLabel={isFa ? "دستور پخت" : "RECIPE"}
                    disabled={scheduleRecipes.length === 0}
                    value={scheduleRecipeSlug}
                    onValueChange={(nextSlug) => {
                      const nextRecipe = scheduleRecipes.find((item) => item.slug === nextSlug);
                      setScheduleRecipeSlug(nextSlug);
                      setScheduleVariationSlug(nextRecipe?.variations[0]?.slug ?? "");
                    }}
                    options={
                      scheduleRecipes.length === 0
                        ? [{ value: "", label: isFa ? "دستور منتشرشده‌ای نیست" : "No published recipes" }]
                        : scheduleRecipes.map((item) => ({ value: item.slug, label: isFa ? item.titleFa : item.titleEn }))
                    }
                  />
                </div>
                {scheduleRecipe && scheduleRecipe.variations.length > 1 && (
                  <div className="space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "نسخه" : "VARIATION"}
                    </span>
                    <FieldSelect
                      dir={isFa ? "rtl" : "ltr"}
                      ariaLabel={isFa ? "نسخه" : "VARIATION"}
                      value={scheduleVariation?.slug ?? ""}
                      onValueChange={setScheduleVariationSlug}
                      options={scheduleRecipe.variations.map((item) => ({ value: item.slug, label: isFa ? item.nameFa : item.nameEn }))}
                    />
                  </div>
                )}
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "زمان سرو (به وقت محلی دستگاه)" : "SERVE AT (DEVICE LOCAL TIME)"}
                  </span>
                  <Input
                    type="datetime-local"
                    value={scheduleServeAt}
                    onChange={(event) => setScheduleServeAt(event.target.value)}
                    className="font-mono text-sm font-bold focus:bg-cream"
                    dir="ltr"
                    aria-label={isFa ? "زمان سرو غذا" : "Meal serving time"}
                  />
                </Label>
                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "حاشیهٔ اطمینان" : "TIME BUFFER"}
                  </span>
                  <FieldSelect
                    dir={isFa ? "rtl" : "ltr"}
                    ariaLabel={isFa ? "حاشیهٔ اطمینان" : "TIME BUFFER"}
                    value={String(scheduleBufferMin)}
                    onValueChange={(next) => setScheduleBufferMin(Number(next))}
                    options={[0, 10, 15, 30, 60].map((minutes) => ({
                      value: String(minutes),
                      label: isFa ? `${localizeDigits(String(minutes), "fa")} دقیقه` : `${minutes} min`,
                    }))}
                  />
                </div>
                {scheduleRecipe && scheduleRecipe.restMin > 0 && (
                  <div className="space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "جای استراحت در برنامه" : "REST POSITION"}
                    </span>
                    <FieldSelect
                      dir={isFa ? "rtl" : "ltr"}
                      ariaLabel={isFa ? "جای استراحت در برنامه" : "REST POSITION"}
                      value={scheduleRestPlacement}
                      onValueChange={(next) => setScheduleRestPlacement(next as "before-cook" | "after-cook")}
                      options={[
                        { value: "before-cook", label: isFa ? "پیش از پخت" : "Before cooking" },
                        { value: "after-cook", label: isFa ? "پس از پخت" : "After cooking" },
                      ]}
                    />
                  </div>
                )}
                <p className="text-xs leading-6 text-ink-soft">
                  {isFa
                    ? "زمان‌ها از اطلاعات دستور می‌آیند و پشت‌سرهم محاسبه می‌شوند. جای مرحلهٔ استراحت را خودتان تعیین کنید؛ اگر استراحت در زمان تخمیر حساب شده، دوباره شمرده نشود."
                    : "Durations come from the recipe fields and are scheduled sequentially. Choose where rest belongs; if it is already included in fermentation, avoid counting it twice."}
                </p>
              </div>
            )}

            {def.mathKind === "brine-percent" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "مبنای درصد نمک" : "SALT PERCENTAGE BASIS"}
                  </span>
                  <FieldSelect
                    dir={isFa ? "rtl" : "ltr"}
                    ariaLabel={isFa ? "مبنای درصد نمک" : "SALT PERCENTAGE BASIS"}
                    value={brineBasis}
                    onValueChange={(next) => setBrineBasis(next as BrineBasis)}
                    options={[
                      { value: "water", label: isFa ? "وزن آب" : "Water weight" },
                      { value: "produce", label: isFa ? "وزن سبزی یا میوه" : "Produce weight" },
                      { value: "produce-water", label: isFa ? "مجموع وزن آب و سبزی یا میوه" : "Combined water and produce weight" },
                    ]}
                  />
                </div>
                {(brineBasis === "water" || brineBasis === "produce-water") && (
                  <Label className="block space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "وزن آب (گرم)" : "WATER WEIGHT (G)"}
                    </span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="1000000"
                      step="1"
                      value={brineWaterDraft}
                      onChange={(event) => setBrineWaterDraft(event.target.value)}
                      className="font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                  </Label>
                )}
                {(brineBasis === "produce" || brineBasis === "produce-water") && (
                  <Label className="block space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "وزن سبزی یا میوه (گرم)" : "PRODUCE WEIGHT (G)"}
                    </span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="1000000"
                      step="1"
                      value={brineProduceDraft}
                      onChange={(event) => setBrineProduceDraft(event.target.value)}
                      className="font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                  </Label>
                )}
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "درصدِ نوشته‌شده در دستور آزموده" : "PERCENT FROM A TESTED RECIPE"}
                  </span>
                  <div className="relative">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0.01"
                      max="99.9"
                      step="0.1"
                      placeholder={isFa ? "مثلاً مقدارِ درج‌شده در دستور" : "Enter the recipe’s value"}
                      value={brinePercentDraft}
                      onChange={(event) => setBrinePercentDraft(event.target.value)}
                      className="pe-10 font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                    <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center font-mono font-bold text-ink-soft">%</span>
                  </div>
                </Label>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    <p>
                      {isFa
                        ? "برای تخمیر، درصد عمومی و یکسانی برای همهٔ مواد وجود ندارد. مقدار را از دستور آزمودهٔ همان محصول وارد کن و آن را خودسرانه کم‌وزیاد نکن. این ابزار فقط وزن نمک را محاسبه می‌کند و ایمنی دستور را تأیید نمی‌کند."
                        : "There is no single salt percentage for every fermented food. Enter the value from a tested recipe for that specific food, and do not adjust it arbitrarily. This tool calculates salt weight only; it does not certify a recipe’s safety."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-deep underline underline-offset-2">
                      <a href="https://extension.umn.edu/es/node/172346" target="_blank" rel="noreferrer">
                        {isFa ? "راهنمای تخمیر دانشگاه مینه‌سوتا" : "University of Minnesota fermentation guide"}
                      </a>
                      <a href="https://nchfp.uga.edu/publications/usda-publications" target="_blank" rel="noreferrer">
                        {isFa ? "راهنمای USDA / NCHFP" : "USDA / NCHFP guide"}
                      </a>
                    </div>
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {def.mathKind === "yeast-conversion" && (
              <div className="space-y-4">
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "وزن مخمر (گرم)" : "YEAST WEIGHT (G)"}
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    max="100000"
                    step="0.1"
                    value={yeastAmountDraft}
                    onChange={(event) => setYeastAmountDraft(event.target.value)}
                    className="font-mono text-sm font-bold focus:bg-cream"
                    dir="ltr"
                  />
                </Label>
                <div className="block">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "از نوع" : "FROM"}
                  </span>
                  <div className="mt-1.5">
                    <FieldSelect
                      dir={isFa ? "rtl" : "ltr"}
                      ariaLabel={isFa ? "از نوع" : "FROM"}
                      value={yeastFrom}
                      onValueChange={(value) => setYeastFrom(value as YeastType)}
                      options={(["fresh", "active-dry", "instant"] as YeastType[]).map((type) => ({
                        value: type,
                        label: yeastTypeLabel(type, isFa),
                      }))}
                    />
                  </div>
                </div>
                <div className="block">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "به نوع" : "TO"}
                  </span>
                  <div className="mt-1.5">
                    <FieldSelect
                      dir={isFa ? "rtl" : "ltr"}
                      ariaLabel={isFa ? "به نوع" : "TO"}
                      value={yeastTo}
                      onValueChange={(value) => setYeastTo(value as YeastType)}
                      options={(["fresh", "active-dry", "instant"] as YeastType[]).map((type) => ({
                        value: type,
                        label: yeastTypeLabel(type, isFa),
                      }))}
                    />
                  </div>
                </div>
                <div className="block">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "مرجع تبدیل" : "CONVERSION REFERENCE"}
                  </span>
                  <div className="mt-1.5">
                    <FieldSelect
                      dir={isFa ? "rtl" : "ltr"}
                      ariaLabel={isFa ? "مرجع تبدیل" : "CONVERSION REFERENCE"}
                      value={yeastConvention}
                      onValueChange={(value) => setYeastConvention(value as YeastConversionConvention)}
                      options={[
                        { value: "home", label: isFa ? "پخت خانگی" : "Home baking" },
                        { value: "professional", label: isFa ? "مرجع حرفه‌ای" : "Professional reference" },
                      ]}
                    />
                  </div>
                </div>
                <p className="text-xs leading-6 text-ink-soft">
                  {isFa
                    ? "نسبت میان منابع و برندها کمی فرق می‌کند. مرجع حرفه‌ای برای مخمر خشک فعال با مخمر فوری تفاوت دارد؛ برای دستور خودتان، راهنمای سازندهٔ همان مخمر اولویت دارد."
                    : "Ratios vary slightly by source and brand. The professional reference distinguishes active dry from instant; follow the instructions for your yeast brand when available."}
                </p>
              </div>
            )}

            {def.mathKind === "hydration-adjuster" && (
              <div className="space-y-4">
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "وزن کل آرد (گرم)" : "TOTAL FLOUR (G)"}
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    max="1000000"
                    step="1"
                    value={hydrationFlourDraft}
                    onChange={(event) => setHydrationFlourDraft(event.target.value)}
                    className="font-mono text-sm font-bold focus:bg-cream"
                    dir="ltr"
                  />
                </Label>
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "مایع فعلیِ فرمول (گرم)" : "CURRENT FORMULA LIQUID (G)"}
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="1000000"
                    step="1"
                    value={hydrationLiquidDraft}
                    onChange={(event) => setHydrationLiquidDraft(event.target.value)}
                    className="font-mono text-sm font-bold focus:bg-cream"
                    dir="ltr"
                  />
                </Label>
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "هیدراتاسیون هدف" : "TARGET HYDRATION"}
                  </span>
                  <div className="relative">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="300"
                      step="0.1"
                      value={hydrationTargetDraft}
                      onChange={(event) => setHydrationTargetDraft(event.target.value)}
                      className="pe-10 font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                    <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center font-mono font-bold text-ink-soft">%</span>
                  </div>
                </Label>
                <p className="text-xs leading-6 text-ink-soft">
                  {isFa
                    ? "همهٔ آردها و مایعاتی را وارد کنید که در فرمول هیدراتاسیون حساب می‌کنید. آرد و آبِ داخل استارتر یا پیش‌خمیر را هم جداگانه به جمع اضافه کنید؛ روغن و تخم‌مرغ را در این محاسبهٔ پایه مایع هیدراتاسیون در نظر نگیرید."
                    : "Include all flour and formula liquids counted in your hydration. Add the flour and water inside a starter or preferment to their totals; this basic calculation does not count oil or eggs as hydration liquid."}
                </p>
              </div>
            )}

            {def.mathKind === "oven-temperature" && (
              <div className="space-y-4">
                <fieldset>
                  <legend className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "واحد دمای ورودی" : "INPUT UNIT"}
                  </legend>
                  <SegmentedTabs
                    dir={isFa ? "rtl" : "ltr"}
                    value={ovenTemperatureUnit}
                    onValueChange={(val) => {
                      const nextUnit = val as OvenTemperatureUnit;
                      if (ovenTemperatureUnit !== nextUnit) {
                        const current = Number(ovenTemperatureDraft.replace(",", "."));
                        if (Number.isFinite(current)) {
                          const converted = nextUnit === "f" ? (current * 9) / 5 + 32 : ((current - 32) * 5) / 9;
                          setOvenTemperatureDraft(String(Math.round(converted * 10) / 10));
                        }
                        setOvenTemperatureUnit(nextUnit);
                      }
                    }}
                    className="mt-1.5"
                    triggerClassName="min-h-11 text-sm tracking-normal"
                    options={(["c", "f"] as OvenTemperatureUnit[]).map((nextUnit) => ({
                      value: nextUnit,
                      label: `°${nextUnit.toUpperCase()}`,
                    }))}
                  />
                </fieldset>
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? `دمای فر (°${ovenTemperatureUnit.toUpperCase()})` : `OVEN TEMPERATURE (°${ovenTemperatureUnit.toUpperCase()})`}
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={ovenTemperatureUnit === "c" ? 0 : 32}
                    max={ovenTemperatureUnit === "c" ? 1000 : 1832}
                    step="1"
                    value={ovenTemperatureDraft}
                    onChange={(event) => setOvenTemperatureDraft(event.target.value)}
                    className="font-mono text-sm font-bold focus:bg-cream"
                    dir="ltr"
                  />
                </Label>
                <p className="text-xs leading-6 text-ink-soft">
                  {isFa
                    ? "با عوض‌کردن واحد، مقدار ورودی هم به همان دما تبدیل می‌شود؛ عدد خروجی معادل دقیق ریاضی است."
                    : "Changing the unit also converts the input to the same temperature; the result is the exact mathematical equivalent."}
                </p>
              </div>
            )}

            {def.mathKind === "dough-temperature" && (
              <div className="space-y-4">
                <fieldset>
                  <legend className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "واحد دما" : "TEMPERATURE UNIT"}
                  </legend>
                  <SegmentedTabs
                    dir={isFa ? "rtl" : "ltr"}
                    value={doughTempUnit}
                    onValueChange={(val) => {
                      const nextUnit = val as DoughTemperatureUnit;
                      if (doughTempUnit === nextUnit) return;
                      const absolute = (raw: string) => {
                        const value = Number(raw.replace(",", "."));
                        if (!Number.isFinite(value)) return raw;
                        const converted = nextUnit === "f" ? value * 9 / 5 + 32 : (value - 32) * 5 / 9;
                        return String(Math.round(converted * 10) / 10);
                      };
                      const difference = (raw: string) => {
                        const value = Number(raw.replace(",", "."));
                        if (!Number.isFinite(value)) return raw;
                        const converted = nextUnit === "f" ? value * 9 / 5 : value * 5 / 9;
                        return String(Math.round(converted * 10) / 10);
                      };
                      setDoughTempDraft((current) => ({
                        target: absolute(current.target),
                        room: absolute(current.room),
                        flour: absolute(current.flour),
                        friction: difference(current.friction),
                        preferment: absolute(current.preferment),
                      }));
                      setDoughTempUnit(nextUnit);
                    }}
                    className="mt-1.5"
                    triggerClassName="min-h-11 text-sm tracking-normal"
                    options={(["c", "f"] as DoughTemperatureUnit[]).map((nextUnit) => ({
                      value: nextUnit,
                      label: `°${nextUnit.toUpperCase()}`,
                    }))}
                  />
                </fieldset>
                {([
                  { key: "target", fa: "دمای هدف خمیر", en: "TARGET DOUGH TEMP" },
                  { key: "room", fa: "دمای محیط", en: "ROOM TEMP" },
                  { key: "flour", fa: "دمای آرد", en: "FLOUR TEMP" },
                  { key: "friction", fa: "ضریب اصطکاک اختلاط", en: "MIXING FRICTION FACTOR" },
                ] as const).map((field) => (
                  <Label key={field.key} className="block space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? `${field.fa} (°${doughTempUnit.toUpperCase()})` : `${field.en} (°${doughTempUnit.toUpperCase()})`}
                    </span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={field.key === "friction" ? 0 : field.key === "target" ? doughTempUnit === "c" ? 0 : 32 : doughTempUnit === "c" ? -50 : -58}
                      max={field.key === "target" ? doughTempUnit === "c" ? 50 : 122 : field.key === "friction" ? doughTempUnit === "c" ? 50 : 90 : doughTempUnit === "c" ? 100 : 212}
                      step="0.1"
                      value={doughTempDraft[field.key]}
                      onChange={(event) => setDoughTempDraft((current) => ({ ...current, [field.key]: event.target.value }))}
                      className="font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                  </Label>
                ))}
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-base border-2 border-border bg-surface p-3 text-sm font-semibold shadow-hard-xs transition-colors duration-100 hover:bg-cream">
                  <span>{isFa ? "پیش‌خمیر یا استارتر در فرمول دارم" : "This dough includes a preferment or starter"}</span>
                  <Switch
                    checked={includePrefermentTemp}
                    onCheckedChange={setIncludePrefermentTemp}
                  />
                </label>
                {includePrefermentTemp && (
                  <Label className="block space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "دمای پیش‌خمیر یا استارتر" : "PREFERMENT / STARTER TEMP"} (°{doughTempUnit.toUpperCase()})
                    </span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={doughTempUnit === "c" ? -50 : -58}
                      max={doughTempUnit === "c" ? 100 : 212}
                      step="0.1"
                      value={doughTempDraft.preferment}
                      onChange={(event) => setDoughTempDraft((current) => ({ ...current, preferment: event.target.value }))}
                      className="font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                  </Label>
                )}
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa
                      ? "اصطکاک به همزن، سرعت، زمان و اندازهٔ خمیر وابسته است. برای کالیبره‌کردن، یک پخت آزمایشی انجام دهید: (دمای خمیر خروجی × تعداد عامل‌ها) − دمای اتاق − آرد − آب (و دمای پیش‌خمیر، اگر هست). با پیش‌خمیر، تعداد عامل‌ها ۴ است."
                      : "Friction depends on mixer, speed, mixing time, and batch size. To calibrate it, mix a test batch: (finished dough temp × factor count) − room − flour − water (and preferment, if used). With a preferment, the factor count is 4."}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {def.mathKind === "ice-water" && (
              <div className="space-y-4">
                <fieldset>
                  <legend className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "واحد دما" : "TEMPERATURE UNIT"}
                  </legend>
                  <SegmentedTabs
                    dir={isFa ? "rtl" : "ltr"}
                    value={iceWaterUnit}
                    onValueChange={(val) => {
                      const nextUnit = val as IceWaterUnit;
                      if (iceWaterUnit === nextUnit) return;
                      const toNextUnit = (raw: string) => {
                        const value = Number(raw.replace(",", "."));
                        if (!Number.isFinite(value)) return raw;
                        const converted = nextUnit === "f" ? value * 9 / 5 + 32 : (value - 32) * 5 / 9;
                        return String(Math.round(converted * 10) / 10);
                      };
                      setIceWaterDraft((current) => ({
                        ...current,
                        tap: toNextUnit(current.tap),
                        target: toNextUnit(current.target),
                      }));
                      setIceWaterUnit(nextUnit);
                    }}
                    className="mt-1.5"
                    triggerClassName="min-h-11 text-sm tracking-normal"
                    options={(["c", "f"] as IceWaterUnit[]).map((nextUnit) => ({
                      value: nextUnit,
                      label: `°${nextUnit.toUpperCase()}`,
                    }))}
                  />
                </fieldset>
                <Label className="block space-y-1.5">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "کل آبِ لازم در دستور (گرم)" : "TOTAL FORMULA WATER (G)"}
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="1000000"
                    step="1"
                    value={iceWaterDraft.totalWater}
                    onChange={(event) => setIceWaterDraft((current) => ({ ...current, totalWater: event.target.value }))}
                    className="font-mono text-sm font-bold focus:bg-cream"
                    dir="ltr"
                  />
                </Label>
                {([
                  { key: "tap", fa: "دمای آب شیر", en: "TAP WATER TEMP", min: iceWaterUnit === "c" ? 0 : 32 },
                  { key: "target", fa: "دمای آب هدف", en: "TARGET WATER TEMP", min: iceWaterUnit === "c" ? -50 : -58 },
                ] as const).map((field) => (
                  <Label key={field.key} className="block space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? `${field.fa} (°${iceWaterUnit.toUpperCase()})` : `${field.en} (°${iceWaterUnit.toUpperCase()})`}
                    </span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={field.min}
                      max={iceWaterUnit === "c" ? 100 : 212}
                      step="0.1"
                      value={iceWaterDraft[field.key]}
                      onChange={(event) => setIceWaterDraft((current) => ({ ...current, [field.key]: event.target.value }))}
                      className="font-mono text-sm font-bold focus:bg-cream"
                      dir="ltr"
                    />
                  </Label>
                ))}
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa
                      ? "یخ باید خردشده و در نقطهٔ ذوب باشد (۰°C / ۳۲°F). یخ، بخشی از وزن آب دستور است؛ آب و یخ را با هم اضافه نکن."
                      : "Use crushed ice at its melting point (0°C / 32°F). Ice replaces part of the recipe water; do not add it on top of the stated water weight."}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {def.mathKind === "starter-feed" && (
              <fieldset className="space-y-2">
                <legend className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نسبت وزنی استارتر : آرد : آب" : "WEIGHT RATIO · STARTER : FLOUR : WATER"}
                </legend>
                <SegmentedTabs
                  dir={isFa ? "rtl" : "ltr"}
                  value={starterRatioKey}
                  onValueChange={(next) => setStarterRatioKey(next as typeof starterRatioKey)}
                  triggerClassName="min-h-11 tracking-normal"
                  options={STARTER_FEED_RATIOS.map((ratio) => ({
                    value: ratio.key,
                    label: <bdi dir="ltr">{localizeDigits(ratio.key, isFa ? "fa" : "en")}</bdi>,
                  }))}
                />
                <p className="text-xs leading-6 text-ink-soft">
                  {isFa
                    ? "نسبت‌ها بر پایهٔ وزن‌اند؛ مثلاً ۱:۲:۲ یعنی به ازای هر گرم استارتر، ۲ گرم آرد و ۲ گرم آب."
                    : "Ratios are by weight: 1:2:2 means 2 g flour and 2 g water for each 1 g of seed starter."}
                </p>
              </fieldset>
            )}

            {def.mathKind === "pan-size" && (
              <div className="space-y-4">
                <div className="block">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "شکل قالب" : "PAN SHAPE"}
                  </span>
                  <div className="mt-1.5">
                    <FieldSelect
                      dir={isFa ? "rtl" : "ltr"}
                      ariaLabel={isFa ? "شکل قالب" : "PAN SHAPE"}
                      value={panShape}
                      onValueChange={(val) => {
                        const next = val as PanShape;
                        setPanShape(next);
                        setPanFromKey(next === "round" ? "23" : next === "square" ? "20" : "23x33");
                        setPanToKey(next === "round" ? "25" : next === "square" ? "23" : "25x38");
                      }}
                      options={[
                        { value: "round", label: isFa ? "گرد" : "Round" },
                        { value: "square", label: isFa ? "مربع" : "Square" },
                        { value: "rectangular", label: isFa ? "مستطیل" : "Rectangular" },
                      ]}
                    />
                  </div>
                </div>
                <PanSelect
                  label={isFa ? "قالب دستور" : "Recipe pan"}
                  value={panFrom.key}
                  sizes={availablePanSizes}
                  onChange={setPanFromKey}
                  isFa={isFa}
                />
                <PanSelect
                  label={isFa ? "قالب جایگزین" : "Replacement pan"}
                  value={panTo.key}
                  sizes={availablePanSizes}
                  onChange={setPanToKey}
                  isFa={isFa}
                />
              </div>
            )}

            {/* variant select (family-variant / db-families; hidden when single) */}
            {def.selection.shape === "family-variant" && family && family.variants.length > 1 && (
              <div className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نسخه" : "Variation"}
                </span>
                <div className="mt-1.5">
                  <FieldSelect
                    dir={isFa ? "rtl" : "ltr"}
                    ariaLabel={isFa ? "نسخه" : "Variation"}
                    value={variant?.key ?? ""}
                    onValueChange={setVariantKey}
                    options={family.variants.map((v) => ({
                      value: v.key,
                      label: isFa ? v.name.fa : v.name.en,
                    }))}
                  />
                </div>
              </div>
            )}
            {def.selection.shape === "db-families" && recipe && recipe.variations.length > 1 && (
              <div className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نسخه" : "Variation"}
                </span>
                <div className="mt-1.5">
                  <FieldSelect
                    dir={isFa ? "rtl" : "ltr"}
                    ariaLabel={isFa ? "نسخه" : "Variation"}
                    value={scalerVariation?.slug ?? ""}
                    onValueChange={setVariantKey}
                    options={recipe.variations.map((v) => ({
                      value: v.slug,
                      label: isFa ? v.nameFa : v.nameEn,
                    }))}
                  />
                </div>
              </div>
            )}

            {/* direction toggle (brew) */}
            {def.directionToggle && (
              <SegmentedTabs
                dir={isFa ? "rtl" : "ltr"}
                tone="ink"
                className="no-print"
                value={direction}
                onValueChange={(next) => setDirection(next as CoffeeInputType)}
                triggerClassName="min-h-11 text-[10px]"
                options={[
                  {
                    value: "coffee",
                    label: brewMethod?.key === "espresso" ? (isFa ? "دوز قهوه → نوشیدنی" : "Dose → beverage") : (isFa ? "قهوه ← آب" : "Coffee → Water"),
                  },
                  {
                    value: "water",
                    label: brewMethod?.key === "espresso" ? (isFa ? "نوشیدنی → دوز قهوه" : "Beverage → dose") : (isFa ? "آب ← قهوه" : "Water → Coffee"),
                  },
                ]}
              />
            )}

            {/* numeric inputs from the registry */}
            {countDef && (
              <Label className="block space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {`${isFa ? countDef.labelFa : countDef.labelEn} (${countDef.min}–${countDef.max})`}
                </span>
                <Input
                  type="number"
                  inputMode="numeric"
                  dir="ltr"
                  min={countDef.min}
                  max={countDef.max}
                  value={countDraft}
                  onChange={(e) => setCountDraft(e.target.value)}
                  className="font-mono text-sm font-bold focus:bg-cream"
                />
              </Label>
            )}
            {weightDef && <Label className="block space-y-1.5">
              <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {def.mathKind === "brew-ratio" && brewMethod?.key === "espresso"
                  ? (direction === "coffee" ? (isFa ? "وزن قهوهٔ خشک" : "DRY COFFEE DOSE") : (isFa ? "وزن نوشیدنی اسپرسو" : "ESPRESSO BEVERAGE WEIGHT"))
                  : weightDef && countDef
                  ? `${isFa ? weightDef.labelFa : weightDef.labelEn} — ${unit === "g" ? `${weightDef.min}–${weightDef.max} g` : "oz"}`
                  : `${isFa ? weightDef?.labelFa ?? "" : weightDef?.labelEn ?? ""} (${unit === "g" ? "g" : "oz"})`}
              </span>
              <Input
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={countDef ? wMin : 0}
                max={countDef ? wMax : 100000}
                step="any"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className="font-mono text-sm font-bold focus:bg-cream"
              />
            </Label>}

            {/* magnetic ratio slider + number (brew) */}
            {def.mathKind === "brew-ratio" && brewMethod && (
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "نسبت" : "Ratio"}
                  </span>
                  <Badge dir="ltr" variant="mustard" size="sm" className="font-mono text-sm font-bold shadow-hard-xs">
                    {ratioLabel(ratio)}
                  </Badge>
                </div>
                <input
                  type="range"
                  dir="ltr"
                  min={ratioControl.min}
                  max={ratioControl.max}
                  step={ratioControl.step}
                  value={ratio}
                  onChange={(e) => setRatioRaw(snapRatioToStep(Number(e.target.value), ratioControl.step))}
                  aria-label={isFa ? "نسبت قهوه به آب" : "Coffee to water ratio"}
                  aria-valuetext={`${ratioLabel(ratio)}${ratio >= recommendedMin && ratio <= recommendedMax ? `, ${isFa ? "در بازه پیشنهادی" : "recommended range"}` : ""}`}
                  aria-describedby="coffee-ratio-range-hint"
                  className="coffee-ratio-slider mt-4 h-3 w-full rounded-base border-2 border-border"
                  style={ratioTrackStyle}
                />
                <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] font-bold text-ink-soft" dir="ltr">
                  <span>{ratioLabel(ratioControl.min)}</span>
                  <span className="flex items-center gap-1.5 text-ink" dir={isFa ? "rtl" : "ltr"}>
                    <span aria-hidden className="h-2.5 w-2.5 rounded-[2px] border border-border bg-mustard" />
                    <span>{isFa ? "بازه پیشنهادی:" : "Recommended:"}</span>
                    <bdi dir="ltr">{ratioLabel(recommendedMin)}–{ratioLabel(recommendedMax)}</bdi>
                  </span>
                  <span>{ratioLabel(ratioControl.max)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    min={ratioControl.min}
                    max={ratioControl.max}
                    step={ratioControl.step}
                    value={ratio}
                    onChange={(e) => setRatioRaw(clamp(Number(e.target.value) || ratioControl.min, ratioControl.min, ratioControl.max))}
                    onBlur={() => setRatioRaw(clamp(snapRatioToStep(ratio, ratioControl.step), ratioControl.min, ratioControl.max))}
                    className="h-10 w-24 bg-cream px-2 font-mono text-sm font-bold"
                    aria-label={isFa ? "وارد کردن نسبت قهوه به آب" : "Enter coffee-to-water ratio"}
                  />
                  <span id="coffee-ratio-range-hint" className="font-mono text-[10px] leading-relaxed text-ink-soft">
                    {isFa
                      ? `با گام ${ratioControl.step} حرکت می‌کند؛ نوار زرد محدوده پیشنهادی این روش است.`
                      : `Snaps by ${ratioControl.step}; the yellow band marks this method’s recommendation.`}
                  </span>
                </div>
              </div>
            )}

            {/* toggles */}
            <div className="no-print flex flex-wrap items-center gap-2">
              {def.unitsToggle && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11 duration-100 sm:min-h-[38px]"
                  variant={unit === "oz" ? "mustard" : "neutral"}
                  onClick={toggleUnit}
                  aria-pressed={unit === "oz"}
                >
                  {unit === "g" ? "g → oz" : "oz → g"}
                </Button>
              )}
              {def.mathKind === "bakers" && def.selection.shape === "family-variant" && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11 duration-100 sm:min-h-[38px]"
                  variant={showPct ? "mustard" : "neutral"}
                  onClick={() => setShowPct((v) => !v)}
                  aria-pressed={showPct}
                >
                  {isFa ? "درصد نانوا" : "BAKER'S %"}
                </Button>
              )}
              {def.mathKind === "flour-ratio" && (
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11 duration-100 sm:min-h-[38px]"
                  variant={showPct ? "mustard" : "neutral"}
                  onClick={() => setShowPct((v) => !v)}
                  aria-pressed={showPct}
                >
                  {isFa ? "نسبت" : "RATIO"}
                </Button>
              )}
              <Button
                type="button"
                size="icon"
                variant="neutral"
                onClick={() => window.print()}
                aria-label={isFa ? "چاپ" : "Print"}
                className="ms-auto size-11 min-h-11 bg-cream duration-100 sm:size-[38px] sm:min-h-[38px]"
              >
                <Printer className="h-4 w-4" aria-hidden />
              </Button>
            </div>

            {/* FORMULA.SYS — bakers/flour-ratio selections */}
            {def.mathKind === "bakers" && family && variant && (
              <Surface variant="dashed" className="bg-cream p-3">
                <p className="font-pixel text-[9px] leading-relaxed text-ink">{isFa ? "فرمول مواد" : "FORMULA"}</p>
                <ul className="mt-2 space-y-1">
                  {variant.rows.map((r) => (
                    <li key={r.key} className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider">
                      <span className="text-ink-soft">
                        {isFa ? r.nameFa || ingredientLabel(r.key).fa : r.nameEn || ingredientLabel(r.key).en}
                      </span>
                      <span dir="ltr" className="font-bold text-ink">
                        {Math.round(r.pct * 10) / 10}%
                      </span>
                    </li>
                  ))}
                </ul>
              </Surface>
            )}
            {def.mathKind === "flour-ratio" && pastaPreset && (
              <Surface variant="dashed" className="bg-cream p-3">
                <p className="font-pixel text-[9px] leading-relaxed text-ink">{isFa ? "فرمول مواد" : "FORMULA"}</p>
                <ul className="mt-2 space-y-1">
                  {([["flour", 1], ...Object.entries(pastaPreset.ratios)] as Array<[string, number]>).map(
                    ([key, r]) => (
                      <li key={key} className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider">
                        <span className="text-ink-soft">{isFa ? ingredientLabel(key).fa : ingredientLabel(key).en}</span>
                        <span dir="ltr" className="font-bold text-ink">
                          {(r * 100).toFixed((r * 100) % 1 === 0 ? 0 : 1)}%
                        </span>
                      </li>
                    ),
                  )}
                </ul>
              </Surface>
            )}

            <SectionActionLink
              href="/tools"
              label={isFa ? (ui.back_tools_fa ?? "همهٔ ابزارها") : (ui.back_tools_en ?? "All tools")}
              isFa={isFa}
              intent="back-hub"
              size="sm"
              className="no-print"
            />
          </Surface>

          {/* results */}
          <div className="min-w-0">
            {!outcome ? (
              <Surface variant="dashed" className="flex min-h-[280px] flex-col items-center justify-center bg-cream p-8 text-center">
                <p className="font-pixel text-[10px] leading-relaxed text-ink-soft">{emptyPixel}</p>
                <p className="mt-2 font-mono text-xs uppercase tracking-widest text-ink-soft">{emptyText}</p>
              </Surface>
            ) : outcome.type === "ice-water" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "ترکیب آب و یخ" : "ICE-WATER MIX"}
                  </p>
                  {outcome.status === "ready" ? (
                    <>
                      <Surface variant="flat" className="border-2 border-border bg-mustard p-5 text-center text-ink-on-accent shadow-hard-sm">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                          {isFa ? "یخ خردشده" : "CRUSHED ICE"}
                        </p>
                        <p className="mt-2 font-mono text-5xl font-bold" dir="ltr">
                          {localizeDigits(`${outcome.iceG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} g`, isFa ? "fa" : "en")}
                        </p>
                      </Surface>
                      <dl className="grid gap-3 sm:grid-cols-2">
                        <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                          <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                            {isFa ? "آب شیر" : "TAP WATER"}
                          </dt>
                          <dd className="mt-1 font-mono text-2xl font-bold" dir="ltr">
                            {localizeDigits(`${outcome.tapWaterG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} g`, isFa ? "fa" : "en")}
                          </dd>
                        </Surface>
                        <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                          <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                            {isFa ? "دمای نهایی هدف" : "TARGET MIX TEMPERATURE"}
                          </dt>
                          <dd className="mt-1 font-mono text-2xl font-bold" dir="ltr">
                            {localizeDigits(`${outcome.targetTemperature.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}°${outcome.unit.toUpperCase()}`, isFa ? "fa" : "en")}
                          </dd>
                        </Surface>
                      </dl>
                      <p className="text-sm font-semibold leading-7 text-ink">
                        {isFa
                          ? `از ${localizeDigits(outcome.totalWaterG.toLocaleString("fa-IR", { maximumFractionDigits: 1 }), "fa")} گرم آبِ دستور، ${localizeDigits(outcome.tapWaterG.toLocaleString("fa-IR", { maximumFractionDigits: 1 }), "fa")} گرم آب شیر و ${localizeDigits(outcome.iceG.toLocaleString("fa-IR", { maximumFractionDigits: 1 }), "fa")} گرم یخِ خردشده وزن کنید.`
                          : `From ${outcome.totalWaterG.toLocaleString("en-US", { maximumFractionDigits: 1 })} g formula water, weigh ${outcome.tapWaterG.toLocaleString("en-US", { maximumFractionDigits: 1 })} g tap water and ${outcome.iceG.toLocaleString("en-US", { maximumFractionDigits: 1 })} g crushed ice.`}
                      </p>
                      <p className="rounded-base border-2 border-border bg-surface p-3 font-mono text-xs font-bold leading-6 text-ink" dir="ltr">
                        {localizeDigits(
                          isFa
                            ? `یخ = آب کل × (دمای شیر − دمای هدف) ÷ (دمای شیر + ${outcome.unit === "c" ? "۸۰" : "۱۱۲"})`
                            : `Ice = total water × (tap temp − target temp) ÷ (tap temp + ${outcome.unit === "c" ? "80" : "112"})`,
                          isFa ? "fa" : "en",
                        )}
                      </p>
                    </>
                  ) : (
                    <Alert variant="destructive" className="shadow-hard-xs">
                      <AlertDescription className="w-full text-sm font-semibold leading-7 text-ink">
                        {outcome.status === "below-freezing"
                          ? isFa
                            ? "با آب و یخ معمولی نمی‌شود به دمای زیر صفر درجهٔ سانتی‌گراد (یا زیر ۳۲°F) رسید؛ مخلوط در نقطهٔ انجماد می‌ماند. دمای هدف را بالاتر بگذارید."
                            : "A water-and-ice mix cannot reach below 0°C (32°F); it remains at the freezing point. Set a warmer target."
                          : isFa
                            ? "دمای آب شیر از دمای هدف پایین‌تر است؛ برای رسیدن به هدف، آب را گرم کنید یا دمای هدف را پایین‌تر بگذارید."
                            : "Tap water is already colder than the target. Warm it first or choose a lower target temperature."}
                      </AlertDescription>
                    </Alert>
                  )}
                </Card>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    <p>
                      {isFa
                        ? "این برآورد فرمول رایج نانوایی را با فرض یخ خردشده در ۰°C / ۳۲°F به‌کار می‌برد. اگر یخ از فریزر و سردتر از نقطهٔ ذوب باشد یا تمام یخ آب نشود، دمای واقعی فرق می‌کند؛ با دماسنج اندازه بگیرید."
                        : "This estimate uses a standard professional-baking formula and assumes crushed ice at 0°C / 32°F. Freezer-cold ice or ice that does not fully melt can change the actual result; check with a thermometer."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-deep underline underline-offset-2">
                      <a href="https://resources.escoffier.edu/textbooks/gisslen/professional_baking7th.pdf" target="_blank" rel="noreferrer">
                        {isFa ? "مرجع Professional Baking، بخش دمای خمیر" : "Professional Baking, dough temperature calculations"}
                      </a>
                      <a href="https://nscpolteksby.ac.id/ebook/files/Ebook/Hospitality/Mastering%20the%20Art%20and%20Craft-Wiley/Chapter%20Six%20Baking%20formulas%20and%20bakers%27%20percentages.pdf" target="_blank" rel="noreferrer">
                        {isFa ? "مرجع محاسبهٔ یخ در فرمول نان‌پزی" : "Baking formulas and ice calculation reference"}
                      </a>
                    </div>
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "dough-temperature" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "دمای پیشنهادی آب" : "CALCULATED WATER TEMPERATURE"}
                  </p>
                  <Surface variant="flat" className="border-2 border-border bg-mustard p-5 text-center text-ink-on-accent shadow-hard-sm">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                      {isFa ? "دمای آب برای اختلاط" : "WATER TEMP FOR MIXING"}
                    </p>
                    <p className="mt-2 font-mono text-5xl font-bold" dir="ltr">
                      {localizeDigits(`${outcome.waterTemp.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}°${outcome.unit.toUpperCase()}`, isFa ? "fa" : "en")}
                    </p>
                  </Surface>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                      <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "دمای هدف خمیر" : "TARGET DOUGH TEMP"}
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold" dir="ltr">
                        {localizeDigits(`${outcome.targetDoughTemp.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}°${outcome.unit.toUpperCase()}`, isFa ? "fa" : "en")}
                      </dd>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                      <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "تعداد عامل‌های دما" : "TEMPERATURE FACTORS"}
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold" dir="ltr">
                        {localizeDigits(String(outcome.factorCount), isFa ? "fa" : "en")}
                      </dd>
                    </Surface>
                  </dl>
                  {outcome.waterStatus === "usable-range" && (
                    <div>
                      <SectionActionLink
                        href={`/tools/ice-water?targetTemperature=${encodeURIComponent(String(outcome.waterTemp))}&unit=${outcome.unit}`}
                        label={isFa ? "انتقال دمای آب به محاسبهٔ آب و یخ" : "Use this target in the ice-water calculator"}
                        isFa={isFa}
                        intent="browse-all"
                        size="sm"
                        className="no-print"
                      />
                    </div>
                  )}
                  <p className="rounded-base border-2 border-border bg-surface p-3 font-mono text-xs font-bold leading-6 text-ink" dir="ltr">
                    {localizeDigits(
                      isFa
                        ? `آب = (هدف × ${outcome.factorCount}) − محیط − آرد − اصطکاک${outcome.factorCount === 4 ? " − پیش‌خمیر" : ""}`
                        : `Water = (target × ${outcome.factorCount}) − room − flour − friction${outcome.factorCount === 4 ? " − preferment" : ""}`,
                      isFa ? "fa" : "en",
                    )}
                  </p>
                </Card>
                {outcome.waterStatus !== "usable-range" && (
                  <Alert variant="destructive" className="shadow-hard-xs">
                    <AlertDescription className="w-full text-sm font-semibold leading-7 text-ink">
                      {outcome.waterStatus === "below-freezing"
                        ? isFa
                          ? "دمای محاسبه‌شده زیر نقطهٔ انجماد آب است؛ آبِ مایع به‌تنهایی به این دما نمی‌رسد. مقدار اصطکاک و دماهای ورودی را بازبینی کنید یا روش خنک‌کردن با یخ را جداگانه حساب کنید."
                          : "The calculated water temperature is below freezing. Liquid water alone cannot reach it; review the friction and temperature inputs or calculate an ice-water mix separately."
                        : isFa
                          ? "دمای محاسبه‌شده از نقطهٔ جوش بالاتر است؛ ورودی‌ها و ضریب اصطکاک را دوباره بررسی کنید."
                          : "The calculated water temperature is above boiling; review the inputs and friction factor."}
                    </AlertDescription>
                  </Alert>
                )}
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    <p>
                      {isFa
                        ? "این فرمول یک برآورد برای کنترل دمای خمیر پس از اختلاط است. اصطکاک همزن عدد ثابتی برای همهٔ خمیرها نیست؛ دمای خمیر خروجی را با دماسنج بسنجید و روند خمیر را معیار نهایی قرار دهید."
                        : "This formula estimates the water temperature needed to control dough temperature after mixing. Mixer friction is not universal; measure the finished dough and use its progress as the final guide."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-deep underline underline-offset-2">
                      <a href="https://www.kingarthurbaking.com/blog/2018/05/29/desired-dough-temperature" target="_blank" rel="noreferrer">
                        {isFa ? "راهنمای دمای هدف خمیر از King Arthur" : "King Arthur desired dough temperature guide"}
                      </a>
                      <a href="https://shop.kingarthurbaking.com/content/class-pdfs/BreadPandP_November2024.pdf" target="_blank" rel="noreferrer">
                        {isFa ? "جزوهٔ کنترل دمای خمیر" : "Dough temperature class handout"}
                      </a>
                    </div>
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "oven-temperature" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "دمای معادل فر" : "EQUIVALENT OVEN TEMPERATURE"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                    <Surface variant="flat" className="border-2 border-border bg-surface p-4">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "دمای واردشده" : "INPUT TEMPERATURE"}
                      </p>
                      <p className="mt-2 font-mono text-3xl font-bold text-ink" dir="ltr">
                        {localizeDigits(`${outcome.value.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}°${outcome.from.toUpperCase()}`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                    <div className="flex items-center justify-center font-mono text-2xl font-bold text-brand-deep" aria-hidden>
                      {isFa ? "←" : "→"}
                    </div>
                    <Surface variant="flat" className="border-2 border-border bg-mustard p-4 text-ink-on-accent shadow-hard-sm">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                        {isFa ? "معادل دقیق" : "EXACT EQUIVALENT"}
                      </p>
                      <p className="mt-2 font-mono text-4xl font-bold" dir="ltr">
                        {localizeDigits(`${outcome.convertedValue.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}°${outcome.to.toUpperCase()}`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                  </div>
                  <p className="rounded-base border-2 border-border bg-surface p-3 font-mono text-sm font-bold text-ink" dir="ltr">
                    {outcome.from === "c" ? "°F = (°C × 9 ÷ 5) + 32" : "°C = (°F − 32) × 5 ÷ 9"}
                  </p>
                </Card>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa
                      ? "این تبدیل دقیق واحد دماست، نه تضمین دمای واقعی داخل فر. خطای ترموستات و تفاوت فرها را در نظر بگیرید؛ گازمارک عمداً نیامده چون معادل‌هایش تقریبی‌اند."
                      : "This is an exact unit conversion, not a guarantee of the oven’s actual internal temperature. Account for thermostat and oven variation; gas marks are omitted because their equivalents are approximate."}
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "hydration-adjuster" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "تنظیم مایع خمیر" : "DOUGH LIQUID ADJUSTMENT"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Surface variant="flat" className="border-2 border-border bg-surface p-4">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "هیدراتاسیون فعلی" : "CURRENT HYDRATION"}
                      </p>
                      <p className="mt-2 font-mono text-3xl font-bold text-ink" dir="ltr">
                        {localizeDigits(`${outcome.currentHydrationPct.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}%`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-mustard p-4 text-ink-on-accent shadow-hard-sm">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                        {isFa ? "هیدراتاسیون هدف" : "TARGET HYDRATION"}
                      </p>
                      <p className="mt-2 font-mono text-3xl font-bold" dir="ltr">
                        {localizeDigits(`${outcome.targetHydrationPct.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })}%`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-surface p-4">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "مجموع مایع در هدف" : "TOTAL LIQUID AT TARGET"}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-ink" dir="ltr">
                        {localizeDigits(`${outcome.targetLiquidG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} g`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-surface p-4">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "تغییر لازم" : "LIQUID CHANGE"}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold text-brand-deep" dir="ltr">
                        {localizeDigits(`${outcome.liquidChangeG > 0 ? "+" : ""}${outcome.liquidChangeG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} g`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                  </div>
                  <p className="text-sm font-semibold leading-7 text-ink">
                    {outcome.liquidChangeG > 0
                      ? isFa ? `برای رسیدن به هدف، ${localizeDigits(Math.abs(outcome.liquidChangeG).toLocaleString("fa-IR", { maximumFractionDigits: 1 }), "fa")} گرم مایع اضافه کنید.` : `Add ${Math.abs(outcome.liquidChangeG).toLocaleString("en-US", { maximumFractionDigits: 1 })} g of liquid to reach the target.`
                      : outcome.liquidChangeG < 0
                        ? isFa ? `برای رسیدن به هدف، ${localizeDigits(Math.abs(outcome.liquidChangeG).toLocaleString("fa-IR", { maximumFractionDigits: 1 }), "fa")} گرم از مایع فرمول کم کنید یا از ابتدا نگه دارید.` : `Reduce the formula liquid by ${Math.abs(outcome.liquidChangeG).toLocaleString("en-US", { maximumFractionDigits: 1 })} g, or hold it back from the start.`
                        : isFa ? "مایع فعلی با هیدراتاسیون هدف برابر است؛ تغییری لازم نیست." : "The current liquid already matches the target; no adjustment is needed."}
                  </p>
                </Card>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    <p>
                      {isFa
                        ? "فرمول محاسبه: مجموع مایع ÷ مجموع آرد × ۱۰۰. برای استارتر یا پیش‌خمیر، آرد و مایع داخل آن را هم حساب کنید. این ابزار بافت و جذب آب آرد خاص را پیش‌بینی نمی‌کند؛ آب را متناسب با دستور و رفتار خمیر تنظیم کنید."
                        : "Formula: total liquid ÷ total flour × 100. Count the flour and liquid in any starter or preferment. This tool cannot predict a particular flour’s absorption or dough feel; adjust according to the recipe and the dough."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-deep underline underline-offset-2">
                      <a href="https://www.kingarthurbaking.com/pro/reference/bakers-percentage" target="_blank" rel="noreferrer">
                        {isFa ? "مرجع درصد نان‌وا از King Arthur" : "King Arthur baker’s percentage reference"}
                      </a>
                      <a href="https://www.kingarthurbaking.com/blog/2023/01/11/bread-hydration" target="_blank" rel="noreferrer">
                        {isFa ? "راهنمای هیدراتاسیون نان" : "Bread hydration guide"}
                      </a>
                    </div>
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "yeast-conversion" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "مقدار معادل مخمر" : "YEAST EQUIVALENT"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                    <Surface variant="flat" className="border-2 border-border bg-surface p-4">
                      <p className="text-sm font-semibold text-ink-soft">{yeastTypeLabel(outcome.from, isFa)}</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-ink" dir="ltr">
                        {localizeDigits(`${outcome.amountG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} g`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                    <div className="flex items-center justify-center font-mono text-2xl font-bold text-brand-deep" aria-hidden>
                      {isFa ? "←" : "→"}
                    </div>
                    <Surface variant="flat" className="border-2 border-border bg-mustard p-4 text-ink-on-accent shadow-hard-sm">
                      <p className="text-sm font-semibold">{yeastTypeLabel(outcome.to, isFa)}</p>
                      <p className="mt-2 font-mono text-3xl font-bold" dir="ltr">
                        {localizeDigits(`${outcome.targetG.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 1 })} g`, isFa ? "fa" : "en")}
                      </p>
                    </Surface>
                  </div>
                  <div>
                    <Badge variant="neutral" size="sm" className="font-mono text-sm font-bold shadow-hard-xs" dir="ltr">
                      {localizeDigits(`×${outcome.factor.toLocaleString("en-US", { maximumFractionDigits: 3 })}`, isFa ? "fa" : "en")}
                    </Badge>
                  </div>
                  <p className="text-sm leading-7 text-ink-soft">
                    {isFa
                      ? `مرجع انتخاب‌شده: ${outcome.convention === "home" ? "پخت خانگی" : "حرفه‌ای"}. تبدیل فقط وزنی است؛ قدرت و زمان تخمیر با برند، دما و وضعیت خمیر تغییر می‌کند.`
                      : `Reference: ${outcome.convention === "home" ? "home baking" : "professional"}. This is a weight conversion only; yeast strength and proofing time vary with brand, temperature, and dough conditions.`}
                  </p>
                </Card>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    <p>
                      {isFa
                        ? "راهنمای King Arthur نسبت‌های متفاوتی برای مخمر تازه به خشک فعال و فوری می‌دهد. Red Star برای خمیرهای معمول، خشک فعال و فوری را وزنی ۱:۱ قابل‌جایگزینی می‌داند؛ اما سرعت تخمیر و نیاز به فعال‌سازی ممکن است فرق کند. دستور روی بسته و راهنمای برند خودتان را مقدم بدانید. این ابزار زمان تخمیر را تخمین نمی‌زند."
                        : "King Arthur gives different fresh-to-active-dry and fresh-to-instant ratios. Red Star treats active dry and instant as interchangeable 1:1 by weight in traditional doughs, though proofing speed and activation can differ. Prefer your yeast package’s instructions. This tool does not estimate fermentation time."}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-brand-deep underline underline-offset-2">
                      <a href="https://www.kingarthurbaking.com/pro/reference/yeast" target="_blank" rel="noreferrer">
                        {isFa ? "مرجع حرفه‌ای King Arthur" : "King Arthur professional yeast guide"}
                      </a>
                      <a href="https://redstaryeast.com/frequently-asked-questions/" target="_blank" rel="noreferrer">
                        {isFa ? "پرسش‌های Red Star" : "Red Star yeast FAQ"}
                      </a>
                    </div>
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "brine" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "مقدار نمک" : "SALT AMOUNT"}
                  </p>
                  <Surface variant="flat" className="border-2 border-border bg-mustard p-5 text-center text-ink-on-accent shadow-hard-sm">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                      {isFa ? "نمک لازم" : "SALT REQUIRED"}
                    </p>
                    <p className="mt-1 font-mono text-4xl font-bold sm:text-5xl" dir="ltr">
                      {localizeDigits(`${outcome.saltG.toFixed(1).replace(/\.0$/, "")} g`, isFa ? "fa" : "en")}
                    </p>
                  </Surface>
                  <dl className="grid gap-3 sm:grid-cols-3">
                    <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                      <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "درصد واردشده" : "ENTERED PERCENT"}
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold" dir="ltr">
                        {localizeDigits(`${outcome.percent.toFixed(1).replace(/\.0$/, "")}%`, isFa ? "fa" : "en")}
                      </dd>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                      <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "وزن مبنای درصد" : "PERCENTAGE BASE WEIGHT"}
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold" dir="ltr">
                        {localizeDigits(formatWeightIn(outcome.baseMassG, "g"), isFa ? "fa" : "en")}
                      </dd>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                      <dt className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "مبنای انتخاب‌شده" : "SELECTED BASIS"}
                      </dt>
                      <dd className="mt-1 text-sm font-bold">{brineBasisLabel(outcome.basis, isFa)}</dd>
                    </Surface>
                  </dl>
                  <p className="text-sm leading-7 text-ink-soft">
                    {isFa
                      ? "محاسبه بر اساس وزن مبنای انتخاب‌شده است؛ مثلاً ۲٪ یعنی ۲ گرم نمک به‌ازای هر ۱۰۰ گرم از همان مبنا."
                      : "The selected base is used for the calculation; for example, 2% means 2 g of salt per 100 g of that base."}
                  </p>
                </Card>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa
                      ? "مقدار نمک برای تخمیر روی کیفیت و کنترل فرایند اثر دارد. این عدد فقط تبدیل درصدِ دستور به گرم است؛ از دستور پژوهش‌محور و آزموده پیروی کنید."
                      : "Salt affects fermentation quality and process control. This result only converts a recipe’s percentage to grams; follow a research-based, tested recipe."}
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "schedule" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "برنامهٔ آماده‌سازی" : "PREPARATION PLAN"}
                    </p>
                    <h2 className="mt-2 font-display text-xl font-bold leading-snug">
                      {scheduleRecipe && (isFa ? scheduleRecipe.titleFa : scheduleRecipe.titleEn)}
                    </h2>
                    {scheduleVariation && (
                      <p className="mt-1 text-sm text-ink-soft">{isFa ? scheduleVariation.nameFa : scheduleVariation.nameEn}</p>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Surface variant="flat" className="border-2 border-border bg-surface p-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                        {isFa ? "شروع پیشنهادی" : "SUGGESTED START"}
                      </p>
                      <p className="mt-1 font-mono text-sm font-bold text-ink" dir={isFa ? "rtl" : "ltr"}>
                        {formatScheduleDateTime(outcome.plan.startAtMs, isFa)}
                      </p>
                    </Surface>
                    <Surface variant="flat" className="border-2 border-border bg-mustard p-3 text-ink-on-accent shadow-hard-xs">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                        {isFa ? "زمان سرو" : "SERVE TIME"}
                      </p>
                      <p className="mt-1 font-mono text-sm font-bold" dir={isFa ? "rtl" : "ltr"}>
                        {formatScheduleDateTime(outcome.plan.serveAtMs, isFa)}
                      </p>
                    </Surface>
                  </div>
                  <p className="font-mono text-xs font-bold uppercase tracking-widest text-brand-deep">
                    {isFa ? "کل زمان برنامه" : "TOTAL PLANNING TIME"}: {formatRecipeDuration(outcome.plan.totalMin, isFa)}
                  </p>
                </Card>

                <ol className="space-y-3" aria-label={isFa ? "مراحل برنامه‌ریزی زمانی" : "Schedule timeline"}>
                  {outcome.plan.stages.map((stage, index) => (
                    <li key={stage.kind} className="tool-card relative rounded-base border-2 border-border bg-cream p-4 shadow-shadow">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <Badge variant="mustard" size="sm" className="h-8 min-w-8 font-mono text-xs font-bold">
                            {localizeDigits(String(index + 1).padStart(2, "0"), isFa ? "fa" : "en")}
                          </Badge>
                          <div>
                            <h3 className="font-display font-bold">
                              {scheduleStageLabel(stage.kind, isFa, scheduleVariation?.fermentationType)}
                            </h3>
                            <p className="mt-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                              {formatRecipeDuration(stage.durationMin, isFa)}
                            </p>
                          </div>
                        </div>
                        <div className="min-w-0 text-start sm:min-w-[190px] sm:text-end">
                          <p className="font-mono text-xs font-bold text-ink" dir={isFa ? "rtl" : "ltr"}>
                            {formatScheduleDateTime(stage.startAtMs, isFa)}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-ink-soft" dir={isFa ? "rtl" : "ltr"}>
                            {isFa ? "تا" : "until"} {formatScheduleDateTime(stage.endAtMs, isFa)}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa
                      ? "این برآورد از زمان‌های ثبت‌شدهٔ دستور ساخته شده و مرحله‌ها را پشت‌سرهم فرض می‌کند. زمان واقعی با دما، تجهیزات و هم‌پوشانی کارها فرق می‌کند؛ نتیجه را راهنمای برنامه‌ریزی بدانید."
                      : "This estimate uses the recipe’s listed durations and assumes stages happen one after another. Actual timing varies with temperature, equipment, and overlapping work; use it as a planning guide."}
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "pan-size" ? (
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "مقایسهٔ سطح کف قالب" : "PAN BASE AREA COMPARISON"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <PanSummary
                      label={isFa ? "قالب دستور" : "Recipe pan"}
                      size={outcome.from}
                      area={outcome.fromArea}
                      isFa={isFa}
                    />
                    <PanSummary
                      label={isFa ? "قالب جایگزین" : "Replacement pan"}
                      size={outcome.to}
                      area={outcome.toArea}
                      isFa={isFa}
                    />
                  </div>
                  <Surface variant="flat" className="border-2 border-border bg-mustard p-4 text-center text-ink-on-accent shadow-hard-sm">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest">
                      {isFa ? "ضریب تغییر مقدار مواد" : "INGREDIENT SCALING FACTOR"}
                    </p>
                    <p dir="ltr" className="mt-1 font-mono text-4xl font-bold">
                      {localizeDigits(`×${outcome.factor.toFixed(2)}`, isFa ? "fa" : "en")}
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {localizeDigits(`${outcome.factor > 1 ? "+" : ""}${((outcome.factor - 1) * 100).toFixed(1)}%`, isFa ? "fa" : "en")}
                    </p>
                  </Surface>
                  <p className="text-sm leading-7 text-ink-soft">
                    {isFa
                      ? "برای برآورد اولیه، مقدار مواد دستور را در این ضریب ضرب کنید. فرض محاسبه، قالب‌های هم‌شکل با عمق یکسان است."
                      : "For a first estimate, multiply each recipe ingredient by this factor. This assumes pans with the same shape and depth."}
                  </p>
                </Card>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa
                      ? "این ضریب زمان پخت را تعیین نمی‌کند. عمق قالب و ارتفاع خمیر روی زمان و بافت اثر دارند؛ پخت را جداگانه بررسی کنید."
                      : "This factor does not determine bake time. Pan depth and batter height affect timing and texture; check doneness independently."}{" "}
                    <a
                      href="https://www.kingarthurbaking.com/blog/2025/08/18/baking-pan-size"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-brand-deep underline underline-offset-2"
                    >
                      {isFa ? "منبع: کینگ آرتور" : "Source: King Arthur Baking"}
                    </a>
                  </AlertDescription>
                </Alert>
              </div>
            ) : outcome.type === "brew" ? (
              /* ---------------- brew read-out (coffee layout) ---------------- */
              <div className="space-y-5">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "نتیجه" : "RESULT"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                        {isFa ? "قهوه" : "COFFEE"}
                      </p>
                      <p dir="ltr" className="font-mono text-3xl font-bold text-ink sm:text-4xl">
                        {formatWeightIn(outcome.coffeeG, unit)}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                        {brewMethod?.key === "espresso" ? (isFa ? "نوشیدنی اسپرسو" : "ESPRESSO BEVERAGE") : (isFa ? "آب دم‌آوری" : "BREW WATER")}
                      </p>
                      <p dir="ltr" className="font-mono text-3xl font-bold text-ink sm:text-4xl">
                        {outcome.beverageG !== null ? formatWeightIn(outcome.beverageG, unit) : outcome.waterG !== null ? formatWeightIn(outcome.waterG, unit) : "—"}
                      </p>
                    </div>
                  </div>
                  <div>
                    <Badge dir="ltr" variant="mustard" size="sm" className="font-mono text-xs font-bold shadow-hard-xs">
                      {ratioLabel(outcome.ratio)}
                    </Badge>
                  </div>
                </Card>

                {def.factor && <ScaleMultiplier value={factor} onChange={setFactor} className="tool-card" />}

                {jump && (
                  <RecipeJump slug={jump.slug} href={jump.href} titleFa={jump.titleFa} titleEn={jump.titleEn} note={jump.note} />
                )}

                {brewMethod && (
                  <Surface variant="raised" className="tool-card border-2 border-border p-5 shadow-shadow">
                    <p className="font-pixel text-[9px] leading-relaxed text-ink">{isFa ? "روش دم‌آوری" : "METHOD"}</p>
                    <h2 className="mt-1 font-display text-xl font-bold">
                      {isFa ? brewMethod.name.fa : brewMethod.name.en}
                    </h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <Surface variant="flat" className="border-2 border-border bg-cream p-3">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {isFa ? "دما" : "TEMP"}
                        </p>
                        <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                          {brewMethod.temp}°C
                        </p>
                      </Surface>
                      <Surface variant="flat" className="border-2 border-border bg-cream p-3">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {isFa ? "زمان" : "TIME"}
                        </p>
                        <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                          {brewMethod.timeRange}
                        </p>
                      </Surface>
                      <Surface variant="flat" className="border-2 border-border bg-cream p-3">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {isFa ? "پنجره‌ی نسبت" : "RATIO WINDOW"}
                        </p>
                        <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                          {recommendedMin}–{recommendedMax}
                        </p>
                      </Surface>
                    </div>
                    <div className="mt-4 border-t-2 border-dashed border-line pt-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                        {isFa ? "چرا این نسبت؟" : "WHY THIS RATIO?"}
                      </p>
                      <p dir={isFa ? "rtl" : "ltr"} className="mt-1.5 leading-7 text-ink-soft">
                        {isFa ? brewMethod.description.fa : brewMethod.description.en}
                      </p>
                    </div>
                  </Surface>
                )}

                <Surface variant="raised" className="tool-card border-2 border-border p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "دستورهای مرتبط" : "RELATED RECIPES"}
                  </p>
                  {related.length === 0 ? (
                    <Surface variant="dashed" className="mt-2 bg-cream p-4 text-center font-mono text-[11px] uppercase tracking-widest text-ink-soft">
                      {isFa ? "هنوز دستوری نیست" : "NO RECIPES YET"}
                    </Surface>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {related.map((r) => (
                        <Link
                          key={r.slug}
                          href={`/recipes/${r.slug}`}
                          className="block rounded-base border-2 border-border bg-cream p-3 shadow-hard-sm transition-colors duration-100 hover:bg-surface-dim"
                        >
                          <p className="font-display text-base font-bold leading-snug">
                            {isFa ? r.title_fa : r.title_en}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink-soft">
                            {isFa ? r.description_fa : r.description_en}
                          </p>
                          <span className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                            {isFa ? "دیدن" : "OPEN"}
                            <Arrow className="h-3.5 w-3.5" aria-hidden />
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </Surface>

                <SectionActionLink
                  href={`/recipes?vertical=${def.vertical}`}
                  label={isFa ? "همهٔ دستورهای مرتبط" : "All related recipes"}
                  isFa={isFa}
                  intent="browse-all"
                  size="sm"
                  className="no-print"
                />
              </div>
            ) : (
              /* ---------------- dough grid (UX1 fixed order) ---------------- */
              <div className="space-y-5">
                {/* 1) total weight read-out */}
                <Card className="tool-card gap-3 border-2 border-border bg-cream p-5 shadow-shadow">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {def.mathKind === "starter-feed"
                      ? isFa ? "وزن کل مخلوط پس از تغذیه" : "TOTAL MIX AFTER FEEDING"
                      : isFa ? "وزن کل خمیر" : "TOTAL DOUGH WEIGHT"}
                  </p>
                  <p dir="ltr" className="font-mono text-4xl font-bold text-ink sm:text-5xl">
                    {localizeDigits(formatWeightIn(outcome.totalG, unit), isFa ? "fa" : "en")}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {outcome.hydration !== undefined && (
                      <Badge dir="ltr" variant="mustard" size="sm" className="font-mono text-xs font-bold shadow-hard-xs">
                        {isFa ? "هیدراتاسیون" : "HYDRATION"} {outcome.hydration}%
                      </Badge>
                    )}
                    <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                      {def.mathKind === "starter-feed"
                        ? `${isFa ? "نسبت" : "RATIO"} ${localizeDigits(starterRatio.key, isFa ? "fa" : "en")}`
                        : `${outcome.count} × ${formatWeightIn(outcome.weightG ?? 0, unit)}${factor !== 1 ? ` · ×${factor}` : ""} · ${selectedLabel}`}
                    </span>
                  </div>
                </Card>

                {/* 2) shared scale multiplier */}
                {def.factor && <ScaleMultiplier value={factor} onChange={setFactor} className="tool-card" />}

                {/* 3) shared recipe jump */}
                {jump && (
                  <RecipeJump slug={jump.slug} href={jump.href} titleFa={jump.titleFa} titleEn={jump.titleEn} note={jump.note} />
                )}

                {/* 4) shared result grid — % / ratio rides the sub line.
                    The scaler always shows % + BASE FLOUR (it has no toggle);
                    pizza/pasta show their %/ratio when the toggle is on. */}
                <CalcResultGrid
                  revealKey={`${familyKey}/${variant?.key ?? ""}|${presetKey}/${scalerVariation?.slug ?? ""}`}
                  rows={outcome.rows.map((r) => ({
                    key: r.key,
                    nameFa: r.nameFa || ingredientLabel(r.key).fa,
                    nameEn: r.nameEn || ingredientLabel(r.key).en,
                    amount: localizeDigits(formatWeightIn(r.grams, unit), isFa ? "fa" : "en"),
                    sub:
                      def.mathKind === "starter-feed"
                        ? `${localizeDigits(String(r.pct), isFa ? "fa" : "en")}% ${isFa ? "از وزن کل" : "OF TOTAL"}`
                        : def.selection.shape === "db-families"
                        ? `${r.pct}%` +
                          (r.highlight ? ` · ${isFa ? "آرد پایه" : "BASE FLOUR"}` : "")
                        : showPct
                          ? `${r.pct}%`
                          : undefined,
                    highlight: r.highlight,
                  }))}
                />
                {def.mathKind === "starter-feed" && (
                  <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface px-4 py-3 text-sm leading-7 text-ink-soft shadow-hard-xs">
                    <AlertDescription className="w-full">
                      {isFa
                        ? "این ابزار فقط مقدار وزنی مواد را می‌سازد؛ زمان آماده‌شدن استارتر به دمای محیط و وضعیت آن بستگی دارد."
                        : "This tool calculates ingredient weights only. Starter maturity time depends on room temperature and starter health."}{" "}
                      <a
                        href="https://www.kingarthurbaking.com/blog/2025/03/13/sourdough-feeding-ratios"
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-brand-deep underline underline-offset-2"
                      >
                        {isFa ? "منبع: کینگ آرتور" : "Source: King Arthur Baking"}
                      </a>
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function PanSelect({
  label,
  value,
  sizes,
  onChange,
  isFa,
}: {
  label: string;
  value: string;
  sizes: PanSize[];
  onChange: (value: string) => void;
  isFa: boolean;
}) {
  return (
    <div className="block">
      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      <div className="mt-1.5">
        <FieldSelect
          dir={isFa ? "rtl" : "ltr"}
          ariaLabel={label}
          value={value}
          onValueChange={onChange}
          options={sizes.map((size) => {
            const dimensions = size.key.replace("x", " × ");
            return {
              value: size.key,
              label: `${localizeDigits(dimensions, isFa ? "fa" : "en")} ${isFa ? "سانتی‌متر" : "cm"}`,
            };
          })}
        />
      </div>
    </div>
  );
}

function PanSummary({
  label,
  size,
  area,
  isFa,
}: {
  label: string;
  size: PanSize;
  area: number;
  isFa: boolean;
}) {
  const dimensions = localizeDigits(size.key.replace("x", " × "), isFa ? "fa" : "en");
  const formattedArea = new Intl.NumberFormat(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: 0 }).format(area);
  return (
    <Card className="gap-1 border-2 border-border bg-secondary-background p-4 shadow-hard-sm">
      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</p>
      <p dir="ltr" className="mt-1 font-display text-xl font-bold text-ink">
        {dimensions} {isFa ? "سانتی‌متر" : "cm"}
      </p>
      <p dir={isFa ? "rtl" : "ltr"} className="text-sm text-ink-soft">
        {localizeDigits(formattedArea, isFa ? "fa" : "en")} {isFa ? "سانتی‌متر مربع" : "cm²"}
      </p>
    </Card>
  );
}
