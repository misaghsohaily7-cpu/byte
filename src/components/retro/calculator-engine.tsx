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
 * The brew-ratio kind keeps the A.1 layout (COFFEE/WATER read-out,
 * METHOD.SYS panel, related rail) — same shared parts, different result
 * shape, because ratio tools have no "total dough".
 *
 * Deep links: ?v=<recipe>/<variation> pre-selects (kept from the old
 * /tools/dough contract; /tools/dough now 307s here with its query).
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Printer } from "lucide-react";
import { useLanguage } from "@/context/language-context";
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
import { runEngine, type EngineOutcome } from "@/lib/tools/engine-math";
import type {
  CalcPayload,
  RelatedRecipe,
  ScalerRecipePayload,
} from "@/lib/tools/calc-payload";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { CalcResultGrid } from "@/components/retro/calc-result-grid";
import { RecipeJump } from "@/components/retro/recipe-jump";
import { ScaleMultiplier } from "@/components/retro/scale-multiplier";
import { RetroButton } from "@/components/retro/retro-button";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const INPUT_CLS =
  "h-12 w-full border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm focus:bg-cream";

const CHIP_BTN =
  "pressable-sm min-h-[38px] border-2 border-ink px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest";

const TOTAL_G_FALLBACK = 250;

export function CalculatorEngine({
  def,
  payload,
}: {
  def: CalculatorDefinition;
  payload: CalcPayload;
}) {
  const { isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;
  const searchParams = useSearchParams();

  /* ---------------- resolve the selection ---------------- */
  const families = payload.shape === "families" ? payload.families : [];
  const scalerRecipes = payload.shape === "scalable" ? payload.recipes : [];
  const related = payload.shape === "related" ? payload.related : [];

  /* ?v=<recipe>/<variation> deep links (the old /tools/dough contract,
     forwarded by the 307 stub) become the INITIAL selection — a plain
     derivation consumed ONLY by the useState initializers below (React
     ignores init values after mount; the tiny scan per render is fine),
     so no effect-driven setState cascade. */
  const preselect = (() => {
    const v = searchParams?.get("v") ?? null;
    if (!v) return null;
    const [recipeSlug, variationSlug] = v.split("/");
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
    if (!brewMethod) return null;
    return runEngine({
      mathKind: "brew-ratio",
      method: brewMethod,
      ratio,
      direction,
      amountG: committed.a,
      factor,
    });
  }, [def, variant, recipe, scalerVariation, pastaPreset, brewMethod, ratio, direction, committed, factor]);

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
          : "";

  const emptyPixel =
    def.selection.shape === "family-variant"
      ? "PICK.A.FAMILY"
      : def.selection.shape === "db-families"
        ? scalerRecipes.length === 0
          ? "NO.SCALABLE.RECIPES"
          : "PICK.A.RECIPE"
        : "PICK.A.DOUGH";
  const emptyText =
    def.selection.shape === "family-variant"
      ? isFa
        ? "یک خانواده‌ی خمیر انتخاب کنید"
        : "Select a dough family to compute"
      : def.selection.shape === "db-families"
        ? scalerRecipes.length === 0
          ? isFa
            ? "هنوز دستور نانی با فرمول درصد نان‌وا نیست"
            : "No bread recipe with a baker's-mode formula yet"
          : isFa
            ? "یک دستور نان انتخاب کنید"
            : "Select a bread recipe to scale"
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
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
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
          <div className="h-fit space-y-5 surface-raised p-5 md:sticky md:top-24">
            <p className="font-pixel text-[9px] leading-relaxed text-ink">INPUT.SYS</p>

            {/* family / recipe select */}
            {def.selection.shape === "family-variant" && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "خانواده‌ی خمیر" : "Dough family"}
                </span>
                <select
                  value={familyKey}
                  onChange={(e) => {
                    setFamilyKey(e.target.value);
                    setVariantKey(""); // new family → auto-pick its first variant
                  }}
                  className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
                >
                  <option value="">{isFa ? "— انتخاب کنید —" : "— SELECT —"}</option>
                  {families.map((f) => (
                    <option key={f.key} value={f.key}>
                      {isFa ? f.name.fa : f.name.en}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {def.selection.shape === "db-families" && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "دستور نان" : "Bread recipe"}
                </span>
                <select
                  value={presetKey}
                  onChange={(e) => {
                    setPresetKey(e.target.value);
                    setVariantKey(""); // new recipe → auto-pick its first variation
                  }}
                  className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
                >
                  <option value="">{isFa ? "— انتخاب کنید —" : "— SELECT —"}</option>
                  {scalerRecipes.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {isFa ? r.titleFa : r.titleEn}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {def.selection.shape === "flat" && brewMethod && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "روش دم‌آوری" : "Brew method"}
                </span>
                <select
                  value={presetKey}
                  onChange={(e) => {
                    setPresetKey(e.target.value);
                    const next = BREW_METHODS.find((m) => m.key === e.target.value);
                    if (next) setRatioRaw(defaultRatio(next));
                  }}
                  className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
                >
                  {BREW_METHODS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {isFa ? m.name.fa : m.name.en}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {def.selection.shape === "flat" && !brewMethod && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نوع خمیر" : "Dough type"}
                </span>
                <select
                  value={presetKey}
                  onChange={(e) => setPresetKey(e.target.value)}
                  className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
                >
                  <option value="">{isFa ? "— انتخاب کنید —" : "— SELECT —"}</option>
                  {PASTA_DOUGHS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {isFa ? p.name.fa : p.name.en}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* variant select (family-variant / db-families; hidden when single) */}
            {def.selection.shape === "family-variant" && family && family.variants.length > 1 && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "وریشن" : "Variation"}
                </span>
                <select
                  value={variant?.key ?? ""}
                  onChange={(e) => setVariantKey(e.target.value)}
                  className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
                >
                  {family.variants.map((v) => (
                    <option key={v.key} value={v.key}>
                      {isFa ? v.name.fa : v.name.en}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {def.selection.shape === "db-families" && recipe && recipe.variations.length > 1 && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "وریشن" : "Variation"}
                </span>
                <select
                  value={scalerVariation?.slug ?? ""}
                  onChange={(e) => setVariantKey(e.target.value)}
                  className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
                >
                  {recipe.variations.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {isFa ? v.nameFa : v.nameEn}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* direction toggle (brew) */}
            {def.directionToggle && (
              <div className="no-print grid grid-cols-2 gap-2">
                {(
                  [
                    ["coffee", isFa ? "قهوه ← آب" : "Coffee → Water"],
                    ["water", isFa ? "آب ← قهوه" : "Water → Coffee"],
                  ] as Array<[CoffeeInputType, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDirection(key)}
                    aria-pressed={direction === key}
                    className={cn(
                      CHIP_BTN,
                      "min-h-[44px] w-full font-mono text-[10px] font-bold uppercase tracking-wider",
                      direction === key ? "bg-ink text-cream" : "bg-cream text-ink",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* numeric inputs from the registry */}
            {countDef && (
              <label className="block">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {`${isFa ? countDef.labelFa : countDef.labelEn} (${countDef.min}–${countDef.max})`}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  dir="ltr"
                  min={countDef.min}
                  max={countDef.max}
                  value={countDraft}
                  onChange={(e) => setCountDraft(e.target.value)}
                  className={cn(INPUT_CLS, "mt-1.5")}
                />
              </label>
            )}
            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {weightDef && countDef
                  ? `${isFa ? weightDef.labelFa : weightDef.labelEn} — ${unit === "g" ? `${weightDef.min}–${weightDef.max} g` : "oz"}`
                  : `${isFa ? weightDef?.labelFa ?? "" : weightDef?.labelEn ?? ""} (${unit === "g" ? "g" : "oz"})`}
              </span>
              <input
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={countDef ? wMin : 0}
                max={countDef ? wMax : 100000}
                step="any"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            {/* magnetic ratio slider + number (brew) */}
            {def.mathKind === "brew-ratio" && brewMethod && (
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "نسبت" : "Ratio"}
                  </span>
                  <span dir="ltr" className="border-2 border-ink bg-mustard px-2 py-1 font-mono text-sm font-bold text-ink-on-accent shadow-hard-xs">
                    {ratioLabel(ratio)}
                  </span>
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
                  className="coffee-ratio-slider mt-4 h-3 w-full border-2 border-ink"
                  style={ratioTrackStyle}
                />
                <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] font-bold text-ink-soft" dir="ltr">
                  <span>{ratioLabel(ratioControl.min)}</span>
                  <span className="flex items-center gap-1.5 text-ink" dir={isFa ? "rtl" : "ltr"}>
                    <span aria-hidden className="h-2.5 w-2.5 border border-ink bg-mustard" />
                    <span>{isFa ? "بازه پیشنهادی:" : "Recommended:"}</span>
                    <bdi dir="ltr">{ratioLabel(recommendedMin)}–{ratioLabel(recommendedMax)}</bdi>
                  </span>
                  <span>{ratioLabel(ratioControl.max)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    min={ratioControl.min}
                    max={ratioControl.max}
                    step={ratioControl.step}
                    value={ratio}
                    onChange={(e) => setRatioRaw(clamp(Number(e.target.value) || ratioControl.min, ratioControl.min, ratioControl.max))}
                    onBlur={() => setRatioRaw(clamp(snapRatioToStep(ratio, ratioControl.step), ratioControl.min, ratioControl.max))}
                    className="h-10 w-24 border-2 border-ink bg-cream px-2 font-mono text-sm font-bold shadow-hard-sm"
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
                <button
                  type="button"
                  onClick={toggleUnit}
                  aria-pressed={unit === "oz"}
                  className={cn(CHIP_BTN, unit === "oz" ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink")}
                >
                  {unit === "g" ? "g → oz" : "oz → g"}
                </button>
              )}
              {def.mathKind === "bakers" && def.selection.shape === "family-variant" && (
                <button
                  type="button"
                  onClick={() => setShowPct((v) => !v)}
                  aria-pressed={showPct}
                  className={cn(CHIP_BTN, showPct ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink")}
                >
                  {isFa ? "درصد نانوا" : "BAKER'S %"}
                </button>
              )}
              {def.mathKind === "flour-ratio" && (
                <button
                  type="button"
                  onClick={() => setShowPct((v) => !v)}
                  aria-pressed={showPct}
                  className={cn(CHIP_BTN, showPct ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink")}
                >
                  {isFa ? "نسبت" : "RATIO"}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                aria-label={isFa ? "چاپ" : "Print"}
                className="ms-auto flex h-[38px] w-[38px] items-center justify-center border-2 border-ink bg-cream shadow-hard-sm"
              >
                <Printer className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {/* FORMULA.SYS — bakers/flour-ratio selections */}
            {def.mathKind === "bakers" && family && variant && (
              <div className="border-2 border-dashed border-line bg-cream p-3">
                <p className="font-pixel text-[9px] leading-relaxed text-ink">FORMULA.SYS</p>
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
              </div>
            )}
            {def.mathKind === "flour-ratio" && pastaPreset && (
              <div className="border-2 border-dashed border-line bg-cream p-3">
                <p className="font-pixel text-[9px] leading-relaxed text-ink">FORMULA.SYS</p>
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
              </div>
            )}

            <Link
              href="/tools"
              className="no-print inline-flex min-h-[38px] items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:underline"
            >
              <span aria-hidden>←</span>{" "}
              {isFa ? (ui.back_tools_fa ?? "همه‌ی ابزارها") : (ui.back_tools_en ?? "ALL TOOLS")}
            </Link>
          </div>

          {/* results */}
          <div className="min-w-0">
            {!outcome ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center border-2 border-dashed border-line bg-cream p-8 text-center">
                <p className="font-pixel text-[10px] leading-relaxed text-ink-soft">{emptyPixel}</p>
                <p className="mt-2 font-mono text-xs uppercase tracking-widest text-ink-soft">{emptyText}</p>
              </div>
            ) : outcome.type === "brew" ? (
              /* ---------------- brew read-out (coffee layout) ---------------- */
              <div className="space-y-5">
                <div className="tool-card border-2 border-ink bg-cream p-5 shadow-hard">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "نتیجه" : "RESULT"}
                  </p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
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
                        {isFa ? "آب" : "WATER"}
                      </p>
                      <p dir="ltr" className="font-mono text-3xl font-bold text-ink sm:text-4xl">
                        {formatWeightIn(outcome.waterG, unit)}
                      </p>
                    </div>
                  </div>
                  <p dir="ltr" className="mt-3 inline-block border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-xs font-bold text-ink-on-accent shadow-hard-sm">
                    {ratioLabel(outcome.ratio)}
                  </p>
                </div>

                <ScaleMultiplier value={factor} onChange={setFactor} className="tool-card" />

                {jump && (
                  <RecipeJump slug={jump.slug} href={jump.href} titleFa={jump.titleFa} titleEn={jump.titleEn} note={jump.note} />
                )}

                {brewMethod && (
                  <div className="tool-card surface-raised p-5">
                    <p className="font-pixel text-[9px] leading-relaxed text-ink">METHOD.SYS</p>
                    <h2 className="mt-1 font-display text-xl font-bold">
                      {isFa ? brewMethod.name.fa : brewMethod.name.en}
                    </h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div className="border-2 border-ink bg-cream p-3">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {isFa ? "دما" : "TEMP"}
                        </p>
                        <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                          {brewMethod.temp}°C
                        </p>
                      </div>
                      <div className="border-2 border-ink bg-cream p-3">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {isFa ? "زمان" : "TIME"}
                        </p>
                        <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                          {brewMethod.timeRange}
                        </p>
                      </div>
                      <div className="border-2 border-ink bg-cream p-3">
                        <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {isFa ? "پنجره‌ی نسبت" : "RATIO WINDOW"}
                        </p>
                        <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                          {recommendedMin}–{recommendedMax}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 border-t-2 border-dashed border-line pt-3">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                        {isFa ? "چرا این نسبت؟" : "WHY THIS RATIO?"}
                      </p>
                      <p dir={isFa ? "rtl" : "ltr"} className="mt-1.5 leading-7 text-ink-soft">
                        {isFa ? brewMethod.description.fa : brewMethod.description.en}
                      </p>
                    </div>
                  </div>
                )}

                <div className="tool-card surface-raised p-5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "دستورهای مرتبط" : "RELATED RECIPES"}
                  </p>
                  {related.length === 0 ? (
                    <p className="mt-2 border-2 border-dashed border-line bg-cream p-4 text-center font-mono text-[11px] uppercase tracking-widest text-ink-soft">
                      {isFa ? "هنوز دستوری نیست" : "NO RECIPES YET"}
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {related.map((r) => (
                        <Link
                          key={r.slug}
                          href={`/recipes/${r.slug}`}
                          className="block border-2 border-ink bg-cream p-3 shadow-hard-sm hover:bg-surface-dim"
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
                </div>

                <RetroButton asChild tone="secondary" className="no-print font-mono text-xs">
                  <Link href={`/recipes?vertical=${def.vertical}`}>
                    {isFa ? "همه‌ی دستورهای مرتبط" : "All related recipes"}
                    <Arrow className="h-4 w-4" aria-hidden />
                  </Link>
                </RetroButton>
              </div>
            ) : (
              /* ---------------- dough grid (UX1 fixed order) ---------------- */
              <div className="space-y-5">
                {/* 1) total weight read-out */}
                <div className="tool-card border-2 border-ink bg-cream p-5 shadow-hard">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "وزن کل خمیر" : "TOTAL DOUGH WEIGHT"}
                  </p>
                  <p dir="ltr" className="mt-1 font-mono text-4xl font-bold text-ink sm:text-5xl">
                    {formatWeightIn(outcome.totalG, unit)}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {outcome.hydration !== undefined && (
                      <span dir="ltr" className="inline-block border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-xs font-bold text-ink-on-accent shadow-hard-sm">
                        {isFa ? "هیدراتاسیون" : "HYDRATION"} {outcome.hydration}%
                      </span>
                    )}
                    <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                      {outcome.count} × {formatWeightIn(outcome.weightG ?? 0, unit)}
                      {factor !== 1 ? ` · ×${factor}` : ""} · {selectedLabel}
                    </span>
                  </div>
                </div>

                {/* 2) shared scale multiplier */}
                <ScaleMultiplier value={factor} onChange={setFactor} className="tool-card" />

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
                    amount: formatWeightIn(r.grams, unit),
                    sub:
                      def.selection.shape === "db-families"
                        ? `${r.pct}%` +
                          (r.highlight ? ` · ${isFa ? "آرد پایه" : "BASE FLOUR"}` : "")
                        : showPct
                          ? `${r.pct}%`
                          : undefined,
                    highlight: r.highlight,
                  }))}
                />
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
