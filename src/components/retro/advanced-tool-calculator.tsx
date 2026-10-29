"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Plus, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CalculatorCollectionNav } from "@/components/retro/calculator-collection-nav";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { useLanguage } from "@/context/language-context";
import { UNITS as UNIT_REGISTRY, type UnitKey } from "@/lib/units";
import { localizeDigits } from "@/lib/design/numbers";
import { computeRecipeNutrition, type CalcMode, type NutritionFacts } from "@/lib/recipe-nutrition";
import type { CalcPayload, ToolIngredientPayload, ToolNutritionRecipePayload } from "@/lib/tools/calc-payload";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { convertIngredientUnit } from "@/lib/tools/unit-conversion-math";
import { calculateIngredientYield, type YieldMode } from "@/lib/tools/ingredient-yield-math";
import { scaleBeverageBatch } from "@/lib/tools/beverage-batch-math";
import { calculateCoffeeExtraction } from "@/lib/tools/coffee-extraction-math";
import { calculatePanComparison, type PanDimensions, type PanShape } from "@/lib/tools/pan-size-math";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";

const INPUT = "h-12 w-full min-w-0 border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm focus:bg-cream";
const BUTTON = "pressable-sm min-h-11 border-2 border-ink px-3 py-2 text-sm font-bold";
const AVAILABLE_UNITS: UnitKey[] = ["g", "kg", "oz", "lb", "ml", "l", "tsp", "tbsp", "cup", "cup_us", "cup_metric"];
const MASS_UNITS: UnitKey[] = ["g", "kg", "oz", "lb"];
const VOLUME_UNITS: UnitKey[] = ["ml", "l", "tsp", "tbsp", "cup", "cup_us", "cup_metric"];
const num = (value: string) => value.trim() === "" ? null : Number(value.replace(",", "."));

function format(value: number, isFa: boolean, digits = 2) {
  return localizeDigits(value.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: digits }), isFa ? "fa" : "en");
}

function unitLabel(unit: UnitKey, isFa: boolean) {
  return isFa ? UNIT_REGISTRY[unit].fa : UNIT_REGISTRY[unit].en;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>{children}</label>;
}

function UnitSelect({ value, onChange, isFa, units = AVAILABLE_UNITS }: { value: UnitKey; onChange: (unit: UnitKey) => void; isFa: boolean; units?: UnitKey[] }) {
  return <select value={value} onChange={(event) => onChange(event.target.value as UnitKey)} className={cn(INPUT, "appearance-none")} dir={isFa ? "rtl" : "ltr"}>{units.map((unit) => <option key={unit} value={unit}>{unitLabel(unit, isFa)}</option>)}</select>;
}

function Disclaimer({ children }: { children: ReactNode }) {
  return <p className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft">{children}</p>;
}

function NutritionResult({
  result,
  isFa,
}: {
  result: {
    total: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; fiberG: number | null };
    perServing: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; fiberG: number | null } | null;
    coverage: { covered: number; total: number };
    missing: Array<string | { fa: string; en: string }>;
  } | null;
  isFa: boolean;
}) {
  if (!result) return <p className="text-sm text-ink-soft">{isFa ? "برای دیدن نتیجه، مواد یا روایت را انتخاب کن." : "Choose ingredients or a recipe variation to see results."}</p>;
  const complete = result.coverage.total > 0 && result.coverage.covered === result.coverage.total;
  const metrics: Array<[string, keyof NonNullable<typeof result.perServing>, string]> = [
    [isFa ? "انرژی" : "Energy", "kcal", isFa ? "کیلوکالری" : "kcal"],
    [isFa ? "پروتئین" : "Protein", "proteinG", isFa ? "گرم" : "g"],
    [isFa ? "کربوهیدرات" : "Carbohydrate", "carbsG", isFa ? "گرم" : "g"],
    [isFa ? "چربی" : "Fat", "fatG", isFa ? "گرم" : "g"],
    [isFa ? "فیبر" : "Fiber", "fiberG", isFa ? "گرم" : "g"],
  ];
  const nutrientGrid = (values: NonNullable<typeof result.perServing>) => <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
    {metrics.map(([label, key, unit]) => {
      const value = key === "kcal" && !complete ? null : values[key];
      return <div key={label} className="min-w-0 border-2 border-ink bg-surface p-3">
        <p className="text-xs text-ink-soft">{label}</p>
        <p className="mt-1 break-words font-mono text-lg font-bold" dir="ltr">{value === null ? "—" : `${format(value, isFa)} ${unit}`}</p>
      </div>;
    })}
  </div>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-line pb-3">
      <h2 className="font-display text-xl font-bold">{isFa ? "ارزش غذایی محاسبه‌شده" : "CALCULATED NUTRITION"}</h2>
      <span className={cn("border-2 border-ink px-2 py-1 font-mono text-xs font-bold", complete ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-cream")}>
        {format(result.coverage.covered, isFa, 0)} / {format(result.coverage.total, isFa, 0)} {isFa ? "ماده با دادهٔ کالری" : "ingredients with calorie data"}
      </span>
    </div>
    <div className="space-y-2"><h3 className="text-sm font-bold">{isFa ? "کل دستور" : "WHOLE RECIPE"}</h3>{nutrientGrid(result.total)}</div>
    <div className="space-y-2"><h3 className="text-sm font-bold">{isFa ? "در هر سروینگ" : "PER SERVING"}</h3>{result.perServing ? nutrientGrid(result.perServing) : <p className="border-2 border-ink bg-surface p-3 text-sm text-ink-soft">{isFa ? "تعداد سروینگ معتبر ثبت نشده است." : "A valid serving count is not available."}</p>}</div>
    {!complete && <p className="text-sm leading-6 text-ink-soft">{isFa ? "کالری کامل نمایش داده نشده چون بخشی از مواد دادهٔ معتبر ندارد. خانهٔ خط‌تیره یعنی داده کافی نیست، نه صفر." : "Complete calories are withheld because some ingredients lack valid data. A dash means unknown, not zero."}</p>}
    {result.missing.length > 0 && <p className="text-xs leading-6 text-ink-soft">{isFa ? "مواد با دادهٔ ناقص یا مقدار غیرقابل‌تبدیل: " : "Ingredients with incomplete data or unconvertible amounts: "}{result.missing.map((item) => typeof item === "string" ? item : isFa ? item.fa : item.en).join("، ")}</p>}
  </div>;
}

type ManualNutritionRow = { id: string; ingredientId: string; amount: string; unit: UnitKey };
type BatchRow = { id: string; name: string; amount: string; unit: string };

export function AdvancedToolCalculator({ def, payload }: { def: CalculatorDefinition; payload: CalcPayload }) {
  const { isFa } = useLanguage();
  const verticalColor = getVerticalColor(def.vertical === "health" ? "health" : def.vertical === "drinks" ? "blue" : def.vertical === "coffee" ? "coffee" : "mustard");
  const nutritionPayload = payload.shape === "nutrition-tools" ? payload : null;
  const unitIngredients = payload.shape === "unit-converter" ? payload.ingredients : [];

  const [amount, setAmount] = useState("200");
  const [fromUnit, setFromUnit] = useState<UnitKey>("g");
  const [toUnit, setToUnit] = useState<UnitKey>("cup");
  const [ingredientId, setIngredientId] = useState("");
  const selectedMeasureIngredient = unitIngredients.find((item) => item.id === ingredientId);
  const conversion = useMemo(() => {
    const value = num(amount);
    return value === null ? null : convertIngredientUnit({ amount: value, from: fromUnit, to: toUnit, facts: selectedMeasureIngredient ?? {} });
  }, [amount, fromUnit, toUnit, selectedMeasureIngredient]);

  const [yieldMode, setYieldMode] = useState<YieldMode>("loss");
  const [startG, setStartG] = useState("1000");
  const [lossPct, setLossPct] = useState("10");
  const [usableG, setUsableG] = useState("900");
  const yieldResult = useMemo(() => {
    const start = num(startG);
    const loss = num(lossPct);
    const usable = num(usableG);
    return start === null ? null : calculateIngredientYield({ startG: start, mode: yieldMode, lossPercent: loss ?? undefined, usableG: usable ?? undefined });
  }, [yieldMode, startG, lossPct, usableG]);

  const [baseServings, setBaseServings] = useState("2");
  const [targetServings, setTargetServings] = useState("6");
  const [batchScaleMode, setBatchScaleMode] = useState<"servings" | "volume">("servings");
  const [baseVolumeMl, setBaseVolumeMl] = useState("500");
  const [targetVolumeMl, setTargetVolumeMl] = useState("1000");
  const [batchRows, setBatchRows] = useState<BatchRow[]>([
    { id: "batch-1", name: "", amount: "", unit: "ml" },
  ]);
  const batchResult = useMemo(() => {
    const ingredients = batchRows.map((row) => ({ ...row, amount: num(row.amount) ?? Number.NaN }));
    if (batchScaleMode === "volume") {
      const base = num(baseVolumeMl);
      const target = num(targetVolumeMl);
      return base === null || target === null ? null : scaleBeverageBatch({ basis: "volume", baseVolumeMl: base, targetVolumeMl: target, ingredients });
    }
    const base = num(baseServings);
    const target = num(targetServings);
    return base === null || target === null ? null : scaleBeverageBatch({ baseServings: base, targetServings: target, ingredients });
  }, [batchScaleMode, baseServings, targetServings, baseVolumeMl, targetVolumeMl, batchRows]);

  const [dose, setDose] = useState("18");
  const [beverage, setBeverage] = useState("270");
  const [tds, setTds] = useState("1.4");
  const extraction = useMemo(() => {
    const d = num(dose); const b = num(beverage); const t = num(tds);
    return d === null || b === null || t === null ? null : calculateCoffeeExtraction({ coffeeDoseG: d, beverageG: b, tdsPercent: t });
  }, [dose, beverage, tds]);

  const [fromPan, setFromPan] = useState<PanDimensions>({ shape: "round", widthCm: 23 });
  const [toPan, setToPan] = useState<PanDimensions>({ shape: "round", widthCm: 25 });
  const panResult = useMemo(() => calculatePanComparison(fromPan, toPan), [fromPan, toPan]);

  const [nutritionMode, setNutritionMode] = useState<"recipe" | "ingredients">("recipe");
  const [recipeQuery, setRecipeQuery] = useState("");
  const [searchRecipes, setSearchRecipes] = useState<ToolNutritionRecipePayload[]>([]);
  const [searchRecipesFor, setSearchRecipesFor] = useState("");
  const [discoveredRecipes, setDiscoveredRecipes] = useState<ToolNutritionRecipePayload[]>([]);
  const [recipeSearchState, setRecipeSearchState] = useState<"idle" | "loading" | "error">("idle");
  const [selectedRecipeSlug, setSelectedRecipeSlug] = useState(nutritionPayload?.recipes[0]?.slug ?? "");
  const allNutritionRecipes = useMemo(() => {
    const recipes = [...(nutritionPayload?.recipes ?? []), ...discoveredRecipes];
    return [...new Map(recipes.map((recipe) => [recipe.slug, recipe])).values()];
  }, [nutritionPayload?.recipes, discoveredRecipes]);
  const selectedRecipe = allNutritionRecipes.find((recipe) => recipe.slug === selectedRecipeSlug);
  const normalizedRecipeQuery = recipeQuery.trim();
  const visibleNutritionRecipes = normalizedRecipeQuery.length >= 2
    ? searchRecipesFor === normalizedRecipeQuery ? searchRecipes : []
    : nutritionPayload?.recipes ?? [];
  const visibleRecipeSearchState = normalizedRecipeQuery.length >= 2 ? recipeSearchState : "idle";
  const recipeSelectOptions = selectedRecipe && !visibleNutritionRecipes.some((recipe) => recipe.slug === selectedRecipe.slug)
    ? [selectedRecipe, ...visibleNutritionRecipes]
    : visibleNutritionRecipes;
  const [selectedVariationSlug, setSelectedVariationSlug] = useState(selectedRecipe?.variations[0]?.slug ?? "");
  const currentVariation = selectedRecipe?.variations.find((variation) => variation.slug === selectedVariationSlug) ?? selectedRecipe?.variations[0];
  const [nutritionRows, setNutritionRows] = useState<ManualNutritionRow[]>([{ id: "nutrition-1", ingredientId: "", amount: "", unit: "g" }]);
  const [manualServings, setManualServings] = useState("1");

  useEffect(() => {
    const query = recipeQuery.trim();
    if (!nutritionPayload || query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setRecipeSearchState("loading");
      try {
        const response = await fetch(`/api/tools/nutrition-recipes?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Nutrition recipe search failed");
        const data = await response.json() as { recipes: ToolNutritionRecipePayload[] };
        if (controller.signal.aborted) return;
        setSearchRecipes(Array.isArray(data.recipes) ? data.recipes : []);
        setSearchRecipesFor(query);
        setDiscoveredRecipes((previous) => [...new Map([...previous, ...(Array.isArray(data.recipes) ? data.recipes : [])].map((recipe) => [recipe.slug, recipe])).values()]);
        setRecipeSearchState("idle");
      } catch {
        if (!controller.signal.aborted) setRecipeSearchState("error");
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [recipeQuery, nutritionPayload]);

  const manualNutrition = useMemo(() => {
    if (!nutritionPayload) return null;
    const servings = num(manualServings);
    if (servings === null || !Number.isInteger(servings) || servings < 1) return null;
    const rows = nutritionRows.filter((row) => row.ingredientId && row.amount.trim());
    if (!rows.length) return null;
    const facts: NutritionFacts[] = rows.flatMap((row) => {
      const ingredient = nutritionPayload.ingredients.find((item) => item.id === row.ingredientId);
      return ingredient ? [toNutritionFacts(ingredient)] : [];
    });
    const factsById = new Map(facts.map((fact) => [fact.id, fact]));
    const result = computeRecipeNutrition({
      measureMode: "standard" as CalcMode,
      servings,
      targetPieces: 0,
      targetWeightPerPieceG: 0,
      rows: rows.map((row) => ({ ingredientId: row.ingredientId, amount: num(row.amount) ?? Number.NaN, unit: row.unit })),
      facts,
    });
    const missing = new Set(result.skipped.map((value) => factsById.get(value.split(" (")[0])?.nameFa ?? value.split(" (")[0]));
    for (const row of rows) {
      const ingredient = nutritionPayload.ingredients.find((item) => item.id === row.ingredientId);
      if (ingredient && [ingredient.caloriesPer100g, ingredient.proteinPer100g, ingredient.carbsPer100g, ingredient.fatPer100g, ingredient.fiberPer100g].some((value) => value === null)) {
        missing.add(isFa ? ingredient.nameFa : ingredient.nameEn);
      }
    }
    return { total: { kcal: result.coverage.covered === result.coverage.total && result.coverage.total > 0 ? result.kcal : null, proteinG: result.proteinG, carbsG: result.carbsG, fatG: result.fatG, fiberG: result.fiberG }, perServing: result.perServing ? { ...result.perServing, kcal: result.coverage.covered === result.coverage.total && result.coverage.total > 0 ? result.perServing.kcal : null } : null, coverage: result.coverage, missing: [...missing] };
  }, [nutritionPayload, nutritionRows, manualServings, isFa]);

  const isUnitConverter = def.mathKind === "unit-converter";
  const isYield = def.mathKind === "ingredient-yield";
  const isBeverage = def.mathKind === "beverage-batch";
  const isExtraction = def.mathKind === "coffee-extraction";
  const isPan = def.mathKind === "pan-size";
  const isNutrition = def.mathKind === "nutrition-from-ingredients";
  const title = isFa ? def.nameFa : def.nameEn;

  return <div {...verticalColor.data} className="tool-page flex flex-1 flex-col">
    <Breadcrumbs items={[{ label: isFa ? "ابزارهای آشپزخانه" : "KITCHEN TOOLS", to: "/tools" }, { label: title }]} />
    <ToolPrintStyle />
    <section className="border-b-2 border-ink bg-cream">
      <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 md:py-12">
        <CalculatorCollectionNav def={def} isFa={isFa} />
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{isFa ? def.descFa : def.descEn}</p>
      </div>
    </section>
    <section className="bg-surface-dim">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] md:py-12">
        <div className="h-fit min-w-0 space-y-5 surface-raised p-4 sm:p-5 md:sticky md:top-24">
          <p className="font-pixel text-[9px] leading-relaxed text-ink">INPUT.SYS</p>

          {isUnitConverter && <div className="space-y-4">
            <Field label={isFa ? "مقدار" : "AMOUNT"}><input className={INPUT} type="number" min="0" max="1000000" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} dir="ltr" /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label={isFa ? "از واحد" : "FROM"}><UnitSelect value={fromUnit} onChange={setFromUnit} isFa={isFa} units={unitOptionsFor(fromUnit)} /></Field><Field label={isFa ? "به واحد" : "TO"}><UnitSelect value={toUnit} onChange={setToUnit} isFa={isFa} units={unitOptionsFor(toUnit)} /></Field></div>
            <Field label={isFa ? "مادهٔ اولیه (برای تبدیل وزن و حجم)" : "INGREDIENT (FOR MASS ↔ VOLUME)"}>
              <select className={cn(INPUT, "appearance-none")} value={ingredientId} onChange={(e) => setIngredientId(e.target.value)}>
                <option value="">{isFa ? "بدون مادهٔ مشخص" : "No ingredient selected"}</option>
                {unitIngredients.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{isFa ? ingredient.nameFa : ingredient.nameEn}</option>)}
              </select>
            </Field>
            <Disclaimer>{isFa ? "تبدیل گرم به پیمانه/حجم به چگالی یا وزن پیمانهٔ همان ماده نیاز دارد. اگر دادهٔ معتبر نباشد نتیجه ساخته نمی‌شود؛ تبدیل‌های هم‌جنس دقیق‌اند." : "Mass-to-volume needs curated density or cup-weight data for that ingredient. Missing data is never guessed; same-dimension conversions are exact."}</Disclaimer>
          </div>}

          {isYield && <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2"><button type="button" aria-pressed={yieldMode === "loss"} onClick={() => setYieldMode("loss")} className={cn(BUTTON, yieldMode === "loss" ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface")}>{isFa ? "درصد افت" : "LOSS %"}</button><button type="button" aria-pressed={yieldMode === "target"} onClick={() => setYieldMode("target")} className={cn(BUTTON, yieldMode === "target" ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface")}>{isFa ? "وزن نهایی" : "FINAL MASS"}</button></div>
            <Field label={isFa ? "وزن اولیه (گرم)" : "STARTING MASS (G)"}><input className={INPUT} type="number" min="0.1" max="1000000" step="any" value={startG} onChange={(e) => setStartG(e.target.value)} dir="ltr" /></Field>
            {yieldMode === "loss" ? <Field label={isFa ? "افت تخمینی خودت (٪)" : "YOUR ESTIMATED LOSS (%)"}><input className={INPUT} type="number" min="0" max="99.9" step="any" value={lossPct} onChange={(e) => setLossPct(e.target.value)} dir="ltr" /></Field> : <Field label={isFa ? "وزن قابل‌استفادهٔ نهایی (گرم)" : "FINAL USABLE MASS (G)"}><input className={INPUT} type="number" min="0.1" max={startG} step="any" value={usableG} onChange={(e) => setUsableG(e.target.value)} dir="ltr" /></Field>}
            <Disclaimer>{isFa ? "افت مواد با نوع ماده، پاک‌کردن و روش کار فرق می‌کند. درصد عمومی فرض نشده؛ مقدار مناسبِ کار خودت را وارد کن." : "Yield depends on ingredient, trimming, and technique. No universal loss is assumed; enter your own estimate."}</Disclaimer>
          </div>}

          {isBeverage && <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2"><button type="button" aria-pressed={batchScaleMode === "servings"} onClick={() => setBatchScaleMode("servings")} className={cn(BUTTON, batchScaleMode === "servings" ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface")}>{isFa ? "بر اساس سروینگ" : "By servings"}</button><button type="button" aria-pressed={batchScaleMode === "volume"} onClick={() => setBatchScaleMode("volume")} className={cn(BUTTON, batchScaleMode === "volume" ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface")}>{isFa ? "بر اساس حجم" : "By volume"}</button></div>
            {batchScaleMode === "servings" ? <div className="grid grid-cols-2 gap-3"><Field label={isFa ? "سروینگ مبنا" : "BASE SERVINGS"}><input className={INPUT} type="number" min="1" max="10000" step="1" value={baseServings} onChange={(e) => setBaseServings(e.target.value)} dir="ltr" /></Field><Field label={isFa ? "سروینگ هدف" : "TARGET SERVINGS"}><input className={INPUT} type="number" min="1" max="10000" step="1" value={targetServings} onChange={(e) => setTargetServings(e.target.value)} dir="ltr" /></Field></div> : <div className="grid grid-cols-2 gap-3"><Field label={isFa ? "حجم فعلی (میلی‌لیتر)" : "BASE VOLUME (ML)"}><input className={INPUT} type="number" min="0.1" max="1000000" step="any" value={baseVolumeMl} onChange={(e) => setBaseVolumeMl(e.target.value)} dir="ltr" /></Field><Field label={isFa ? "حجم هدف (میلی‌لیتر)" : "TARGET VOLUME (ML)"}><input className={INPUT} type="number" min="0.1" max="1000000" step="any" value={targetVolumeMl} onChange={(e) => setTargetVolumeMl(e.target.value)} dir="ltr" /></Field></div>}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{isFa ? "مواد دستور" : "INGREDIENTS"}</h2><button type="button" className={cn(BUTTON, "inline-flex items-center gap-1 bg-surface")} onClick={() => setBatchRows((rows) => [...rows, { id: `batch-${Date.now()}`, name: "", amount: "", unit: "ml" }])}><Plus size={15} />{isFa ? "افزودن" : "Add"}</button></div>
              {batchRows.map((row) => <div key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_72px_68px_40px] gap-1.5 border-2 border-ink bg-surface p-1.5 sm:grid-cols-[minmax(0,1fr)_86px_76px_40px]">
                <input className={cn(INPUT, "px-2 text-xs")} aria-label={isFa ? "نام ماده" : "Ingredient name"} placeholder={isFa ? "نام ماده" : "Ingredient"} value={row.name} onChange={(e) => setBatchRows((rows) => rows.map((item) => item.id === row.id ? { ...item, name: e.target.value } : item))} />
                <input className={cn(INPUT, "px-2 text-xs")} aria-label={isFa ? "مقدار" : "Amount"} type="number" min="0" step="any" value={row.amount} onChange={(e) => setBatchRows((rows) => rows.map((item) => item.id === row.id ? { ...item, amount: e.target.value } : item))} dir="ltr" />
                <select className={cn(INPUT, "appearance-none px-1 text-xs")} aria-label={isFa ? "واحد" : "Unit"} value={row.unit} onChange={(e) => setBatchRows((rows) => rows.map((item) => item.id === row.id ? { ...item, unit: e.target.value } : item))} dir="ltr">{["ml", "l", "g", "kg", "cup", "tsp", "tbsp", "piece"].map((unit) => <option key={unit}>{unit}</option>)}</select>
                <button type="button" aria-label={isFa ? "حذف ماده" : "Remove ingredient"} disabled={batchRows.length === 1} className="pressable-sm grid size-10 place-items-center border-2 border-ink bg-cream disabled:opacity-40" onClick={() => setBatchRows((rows) => rows.filter((item) => item.id !== row.id))}><Trash2 size={15} /></button>
              </div>)}
            </div>
            <Disclaimer>{isFa ? "مقیاس بر اساس سروینگ یا حجم خروجی، خطی است؛ حجم واقعی ممکن است با جمع حجم مواد یکی نباشد. برای بچ بزرگ، غلظت نهایی و حل‌شدن مواد را جداگانه بررسی کن." : "Scaling by servings or target output volume is linear; actual yield may differ from the sum of ingredient volumes. For large batches, verify final concentration and dissolution separately."}</Disclaimer>
          </div>}

          {isExtraction && <div className="space-y-4">
            <Field label={isFa ? "قهوهٔ خشک (گرم)" : "DRY COFFEE DOSE (G)"}><input className={INPUT} type="number" min="0" max="500" step="any" value={dose} onChange={(e) => setDose(e.target.value)} dir="ltr" /></Field>
            <Field label={isFa ? "وزن نوشیدنی دم‌شده (گرم)" : "BREWED BEVERAGE MASS (G)"}><input className={INPUT} type="number" min="0" max="5000" step="any" value={beverage} onChange={(e) => setBeverage(e.target.value)} dir="ltr" /></Field>
            <Field label="TDS (%)"><input className={INPUT} type="number" min="0" max="10" step="0.01" value={tds} onChange={(e) => setTds(e.target.value)} dir="ltr" /></Field>
            <Disclaimer>{isFa ? "TDS باید با رفراکتومتر اندازه‌گیری شده باشد. نتیجه تخمینی است و برای محاسبه از وزن نوشیدنی خروجی استفاده می‌کند، نه آب ورودی." : "TDS must be measured with a refractometer. This is an estimate based on brewed beverage mass, not brew-water input."}</Disclaimer>
          </div>}

          {isPan && <div className="space-y-4">
            <PanFields title={isFa ? "قالب فعلی دستور" : "RECIPE PAN"} value={fromPan} onChange={setFromPan} isFa={isFa} />
            <PanFields title={isFa ? "قالب جایگزین" : "REPLACEMENT PAN"} value={toPan} onChange={setToPan} isFa={isFa} />
            <Disclaimer>{isFa ? "ضریب بر اساس مساحت کف و با فرض عمق یکسان است. برای شکل‌ها یا عمق‌های متفاوت، نتیجه تقریبی است و زمان پخت را پیش‌بینی نمی‌کند." : "The factor uses base area and assumes equal depth. Different shapes/depths add uncertainty; it does not predict baking time."}</Disclaimer>
          </div>}

          {isNutrition && nutritionPayload && <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2"><button type="button" aria-pressed={nutritionMode === "recipe"} onClick={() => setNutritionMode("recipe")} className={cn(BUTTON, nutritionMode === "recipe" ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface")}>{isFa ? "انتخاب روایت" : "Choose recipe"}</button><button type="button" aria-pressed={nutritionMode === "ingredients"} onClick={() => setNutritionMode("ingredients")} className={cn(BUTTON, nutritionMode === "ingredients" ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface")}>{isFa ? "ورود مواد" : "Enter ingredients"}</button></div>
            {nutritionMode === "recipe" ? <>
              <Field label={isFa ? "جست‌وجوی دستور یا غذا" : "SEARCH RECIPES"}><input className={INPUT} type="search" value={recipeQuery} onChange={(e) => setRecipeQuery(e.target.value)} placeholder={isFa ? "نام دستور را بنویس…" : "Type a recipe name…"} dir={isFa ? "rtl" : "ltr"} /></Field>
              <Field label={isFa ? "دستور" : "RECIPE"}><select className={cn(INPUT, "appearance-none")} value={selectedRecipeSlug} onChange={(e) => { const next = allNutritionRecipes.find((recipe) => recipe.slug === e.target.value); setSelectedRecipeSlug(e.target.value); setSelectedVariationSlug(next?.variations[0]?.slug ?? ""); }}>
                {recipeSelectOptions.map((recipe) => <option key={recipe.slug} value={recipe.slug}>{isFa ? recipe.titleFa : recipe.titleEn}</option>)}
                {!recipeSelectOptions.length && <option value="">{isFa ? "دستور قابل‌دسترسی پیدا نشد" : "No accessible recipes found"}</option>}
              </select></Field>
              {visibleRecipeSearchState === "loading" && <p aria-live="polite" className="text-xs text-ink-soft">{isFa ? "در حال جست‌وجو…" : "Searching…"}</p>}
              {visibleRecipeSearchState === "error" && <p role="status" className="text-xs text-brand-deep">{isFa ? "جست‌وجو انجام نشد. دوباره تلاش کن." : "Search failed. Please try again."}</p>}
              {normalizedRecipeQuery.length >= 2 && visibleRecipeSearchState === "idle" && searchRecipesFor === normalizedRecipeQuery && searchRecipes.length === 0 && <p className="text-xs text-ink-soft">{isFa ? "دستور قابل‌دسترسی با این نام پیدا نشد." : "No accessible recipe matched this search."}</p>}
              {selectedRecipe && <Field label={isFa ? "روایت" : "VARIATION"}><select className={cn(INPUT, "appearance-none")} value={selectedVariationSlug} onChange={(e) => setSelectedVariationSlug(e.target.value)}>{selectedRecipe.variations.map((variation) => <option key={variation.slug} value={variation.slug}>{isFa ? variation.nameFa : variation.nameEn}</option>)}</select></Field>}
              <p className="text-xs text-ink-soft">{isFa ? `سروینگ دستور: ${currentVariation?.servings ? format(currentVariation.servings, isFa, 0) : "نامشخص"}` : `Recipe servings: ${currentVariation?.servings ?? "unknown"}`}</p>
            </> : <>
              <Field label={isFa ? "تعداد سروینگ" : "SERVINGS"}><input className={INPUT} type="number" min="1" max="10000" step="1" value={manualServings} onChange={(e) => setManualServings(e.target.value)} dir="ltr" /></Field>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{isFa ? "مواد" : "INGREDIENTS"}</h2><button type="button" className={cn(BUTTON, "inline-flex items-center gap-1 bg-surface")} onClick={() => setNutritionRows((rows) => [...rows, { id: `nutrition-${Date.now()}`, ingredientId: "", amount: "", unit: "g" }])}><Plus size={15} />{isFa ? "افزودن" : "Add"}</button></div>
                {nutritionRows.map((row) => <div key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_70px_66px_40px] gap-1.5 border-2 border-ink bg-surface p-1.5 sm:grid-cols-[minmax(0,1fr)_82px_76px_40px]">
                  <select aria-label={isFa ? "ماده" : "Ingredient"} className={cn(INPUT, "appearance-none px-1 text-xs")} value={row.ingredientId} onChange={(e) => setNutritionRows((rows) => rows.map((item) => item.id === row.id ? { ...item, ingredientId: e.target.value } : item))}><option value="">{isFa ? "انتخاب ماده" : "Choose"}</option>{nutritionPayload.ingredients.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{isFa ? ingredient.nameFa : ingredient.nameEn}</option>)}</select>
                  <input aria-label={isFa ? "مقدار" : "Amount"} className={cn(INPUT, "px-1 text-xs")} type="number" min="0" step="any" value={row.amount} onChange={(e) => setNutritionRows((rows) => rows.map((item) => item.id === row.id ? { ...item, amount: e.target.value } : item))} dir="ltr" />
                  <select aria-label={isFa ? "واحد" : "Unit"} className={cn(INPUT, "appearance-none px-1 text-xs")} value={row.unit} onChange={(e) => setNutritionRows((rows) => rows.map((item) => item.id === row.id ? { ...item, unit: e.target.value as UnitKey } : item))} dir="ltr">{[...MASS_UNITS, ...VOLUME_UNITS, "piece" as UnitKey].map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select>
                  <button type="button" aria-label={isFa ? "حذف ماده" : "Remove ingredient"} disabled={nutritionRows.length === 1} className="pressable-sm grid size-10 place-items-center border-2 border-ink bg-cream disabled:opacity-40" onClick={() => setNutritionRows((rows) => rows.filter((item) => item.id !== row.id))}><Trash2 size={15} /></button>
                </div>)}
              </div>
              <p className="text-xs leading-6 text-ink-soft">{isFa ? "برای تبدیل پیمانه یا عدد به گرم، دادهٔ وزن/چگالی همان ماده لازم است؛ اگر موجود نباشد آن ماده در جمع تغذیه‌ای محاسبه نمی‌شود." : "Cup or piece amounts need that ingredient’s curated weight/density. If it is missing, the ingredient is excluded and disclosed."}</p>
            </>}
          </div>}

          <a href="/tools" className="no-print inline-flex min-h-9 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:underline">{isFa ? <><ArrowRight size={15} /> همهٔ ابزارها</> : <>ALL TOOLS <ArrowLeft size={15} /></>}</a>
        </div>

        <div className="min-w-0 space-y-5">
          {isUnitConverter && <div className="tool-card space-y-4 border-2 border-ink bg-cream p-4 shadow-hard sm:p-5">
            <h2 className="font-display text-xl font-bold">{isFa ? "نتیجهٔ تبدیل" : "CONVERSION RESULT"}</h2>
            {conversion ? <div className="border-2 border-ink bg-surface p-5"><p className="break-words font-mono text-3xl font-bold sm:text-4xl" dir="ltr">{format(conversion.amount, isFa, 4)} <span className="text-xl">{unitLabel(conversion.unit, isFa)}</span></p>{conversion.approximate && <span className="mt-3 inline-block border-2 border-ink bg-mustard px-2 py-1 text-xs font-bold">{isFa ? "تقریبی · وابسته به ماده" : "Approximate · ingredient-dependent"}</span>}</div> : <p className="border-2 border-ink bg-surface p-4 text-sm leading-7 text-ink-soft">{isFa ? "این تبدیل با دادهٔ موجود ممکن نیست. برای وزن به حجم، ماده‌ای با چگالی یا وزن پیمانهٔ ثبت‌شده انتخاب کن." : "This conversion is unavailable with current data. For mass-to-volume, choose an ingredient with curated density or cup weight."}</p>}
          </div>}

          {isYield && <ResultCard title={isFa ? "بازده محاسبه‌شده" : "CALCULATED YIELD"}>{yieldResult ? <Metrics items={[[isFa ? "وزن اولیه" : "Starting mass", yieldResult.startG, isFa ? "گرم" : "g"], [isFa ? "مقدار قابل‌استفاده" : "Usable mass", yieldResult.usableG, isFa ? "گرم" : "g"], [isFa ? "افت" : "Loss", yieldResult.lostG, isFa ? "گرم" : "g"], [isFa ? "درصد افت" : "Loss", yieldResult.lossPercent, "%"]]} isFa={isFa} /> : <Invalid isFa={isFa} />}</ResultCard>}

          {isBeverage && <ResultCard title={isFa ? "مقدارهای مقیاس‌شده" : "SCALED BATCH"}>{batchResult ? <><div className="mb-3 border-2 border-ink bg-[var(--vertical-primary)] p-3 font-mono font-bold text-[var(--vertical-text)]">×{format(batchResult.factor, isFa, 3)} · {batchResult.basis === "servings" ? (isFa ? `${batchResult.targetServings === null ? "—" : format(batchResult.targetServings, isFa, 0)} سروینگ` : `${batchResult.targetServings ?? "—"} servings`) : (isFa ? `${batchResult.targetVolumeMl === null ? "—" : format(batchResult.targetVolumeMl, isFa, 0)} میلی‌لیتر` : `${batchResult.targetVolumeMl ?? "—"} ml`)}</div><div className="divide-y-2 divide-line border-2 border-ink bg-surface">{batchResult.ingredients.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><span className="font-semibold">{row.name}</span><bdi dir="ltr" className="font-mono font-bold">{format(row.scaledAmount, isFa, 3)} {row.unit}</bdi></div>)}</div></> : <Invalid isFa={isFa} />}</ResultCard>}

          {isExtraction && <ResultCard title={isFa ? "بازده عصاره‌گیری تخمینی" : "ESTIMATED EXTRACTION YIELD"}>{extraction ? <><div className="border-2 border-ink bg-[var(--vertical-primary)] p-5 text-center text-[var(--vertical-text)]"><p className="font-mono text-4xl font-bold" dir="ltr">{format(extraction.extractionYieldPercent, isFa)}%</p><p className="mt-2 text-sm">{isFa ? "بازده عصاره‌گیری" : "Extraction yield"}</p></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><Metric label={isFa ? "مواد جامد حل‌شده" : "DISSOLVED SOLIDS"} value={`${format(extraction.dissolvedSolidsG, isFa)} ${isFa ? "گرم" : "g"}`} /><Metric label={isFa ? "بازهٔ مرجع رایج" : "COMMON REFERENCE BAND"} value={extraction.referenceBand === "within" ? "18–22%" : extraction.referenceBand === "below" ? (isFa ? "کمتر از ۱۸٪" : "Below 18%") : (isFa ? "بیشتر از ۲۲٪" : "Above 22%")} /></div><p className="mt-4 text-xs leading-6 text-ink-soft">{isFa ? "بازهٔ ۱۸ تا ۲۲ درصد فقط یک مرجع آموزشی رایج است، نه معیار قطعی کیفیت؛ عدد به دقت رفراکتومتر، نمونه‌گیری و روش دم‌آوری وابسته است." : "18–22% is a common educational reference band, not a definitive quality score. The result depends on refractometer accuracy, sampling, and brew method."}</p></> : <Invalid isFa={isFa} />}</ResultCard>}

          {isPan && <ResultCard title={isFa ? "مقایسهٔ سطح کف قالب" : "PAN BASE AREA COMPARISON"}>{panResult ? <><div className="grid gap-3 sm:grid-cols-2"><Metric label={isFa ? "مساحت قالب دستور" : "RECIPE PAN AREA"} value={`${format(panResult.fromArea, isFa)} cm²`} /><Metric label={isFa ? "مساحت قالب جایگزین" : "REPLACEMENT PAN AREA"} value={`${format(panResult.toArea, isFa)} cm²`} /></div><div className="mt-4 border-2 border-ink bg-[var(--vertical-primary)] p-4 text-center text-[var(--vertical-text)]"><p className="font-mono text-3xl font-bold" dir="ltr">×{format(panResult.factor, isFa, 3)}</p><p className="mt-1 text-sm">{isFa ? "ضریب پیشنهادی برای مقیاس مواد" : "Suggested ingredient scaling factor"}</p></div></> : <Invalid isFa={isFa} />}</ResultCard>}

          {isNutrition && <ResultCard title={isFa ? "محاسبهٔ تغذیه" : "NUTRITION ESTIMATE"}>
            {nutritionMode === "recipe" ? <NutritionResult result={currentVariation ? { total: currentVariation.nutrition.total, perServing: currentVariation.nutrition.perServing, coverage: currentVariation.nutrition.coverage, missing: currentVariation.nutrition.skipped } : null} isFa={isFa} /> : <NutritionResult result={manualNutrition} isFa={isFa} />}
          </ResultCard>}
        </div>
      </div>
    </section>
  </div>;
}

function toNutritionFacts(item: ToolIngredientPayload): NutritionFacts {
  return { id: item.id, nameFa: item.nameFa, nameEn: item.nameEn, caloriesPer100g: item.caloriesPer100g, proteinPer100g: item.proteinPer100g, carbsPer100g: item.carbsPer100g, fatPer100g: item.fatPer100g, fiberPer100g: item.fiberPer100g, densityGperMl: item.densityGperMl, cupWeightG: item.cupWeightG, pieceWeightG: item.pieceWeightG };
}

function unitOptionsFor(selected: UnitKey): UnitKey[] {
  return AVAILABLE_UNITS.includes(selected) ? AVAILABLE_UNITS : ["g", "ml", "cup"];
}

function ResultCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="tool-card space-y-4 border-2 border-ink bg-cream p-4 shadow-hard sm:p-5"><h2 className="font-display text-xl font-bold">{title}</h2>{children}</section>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 border-2 border-ink bg-surface p-3"><p className="text-xs text-ink-soft">{label}</p><p className="mt-1 break-words font-mono text-lg font-bold" dir="ltr">{value}</p></div>;
}

function Metrics({ items, isFa }: { items: Array<[string, number, string]>; isFa: boolean }) {
  return <div className="grid gap-3 sm:grid-cols-2">{items.map(([label, value, unit]) => <Metric key={label} label={label} value={`${format(value, isFa)} ${unit}`} />)}</div>;
}

function Invalid({ isFa }: { isFa: boolean }) {
  return <p className="border-2 border-ink bg-surface p-4 text-sm leading-7 text-ink-soft">{isFa ? "مقدارهای ورودی را بررسی کن؛ عدد نامعتبر یا بازهٔ غیرممکن نتیجه‌ای نشان نمی‌دهد." : "Check the input values. Invalid or impossible ranges do not produce a result."}</p>;
}

function PanFields({ title, value, onChange, isFa }: { title: string; value: PanDimensions; onChange: (value: PanDimensions) => void; isFa: boolean }) {
  const shapeLabel: Record<PanShape, string> = { round: isFa ? "گرد" : "Round", square: isFa ? "مربع" : "Square", rectangular: isFa ? "مستطیل" : "Rectangle" };
  const isRect = value.shape === "rectangular";
  const set = (patch: Partial<PanDimensions>) => onChange({ ...value, ...patch });
  return <fieldset className="space-y-3 border-2 border-ink bg-surface p-3"><legend className="px-1 text-sm font-bold">{title}</legend>
    <Field label={isFa ? "شکل" : "SHAPE"}><select className={cn(INPUT, "appearance-none")} value={value.shape} onChange={(e) => { const shape = e.target.value as PanShape; onChange({ shape, widthCm: value.widthCm || (shape === "round" ? 23 : 20), ...(shape === "rectangular" ? { lengthCm: value.lengthCm || 30 } : {}) }); }}><option value="round">{shapeLabel.round}</option><option value="square">{shapeLabel.square}</option><option value="rectangular">{shapeLabel.rectangular}</option></select></Field>
    <div className={cn("grid gap-3", isRect ? "grid-cols-2" : "grid-cols-1")}>
      <Field label={isFa ? (value.shape === "round" ? "قطر (سانتی‌متر)" : "عرض / ضلع (سانتی‌متر)") : (value.shape === "round" ? "DIAMETER (CM)" : "WIDTH / SIDE (CM)")}><input className={INPUT} type="number" min="0.1" max="200" step="any" value={value.widthCm} onChange={(e) => set({ widthCm: num(e.target.value) ?? 0 })} dir="ltr" /></Field>
      {isRect && <Field label={isFa ? "طول (سانتی‌متر)" : "LENGTH (CM)"}><input className={INPUT} type="number" min="0.1" max="300" step="any" value={value.lengthCm ?? ""} onChange={(e) => set({ lengthCm: num(e.target.value) ?? 0 })} dir="ltr" /></Field>}
    </div>
  </fieldset>;
}
