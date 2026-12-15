"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { SectionActionLink } from "@/components/retro/action-link";
import { CalculatorCollectionNav } from "@/components/retro/calculator-collection-nav";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldSelect } from "@/components/ui/field-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { SegmentedTabs } from "@/components/ui/tabs";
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
  return (
    <Label className="block min-w-0 space-y-1.5">
      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      {children}
    </Label>
  );
}

function UnitSelect({ value, onChange, isFa, units = AVAILABLE_UNITS }: { value: UnitKey; onChange: (unit: UnitKey) => void; isFa: boolean; units?: UnitKey[] }) {
  return (
    <FieldSelect
      value={value}
      onValueChange={(next) => onChange(next as UnitKey)}
      dir={isFa ? "rtl" : "ltr"}
      options={units.map((unit) => ({ value: unit, label: unitLabel(unit, isFa) }))}
    />
  );
}

function Disclaimer({ children }: { children: ReactNode }) {
  return (
    <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
      <AlertDescription className="w-full">{children}</AlertDescription>
    </Alert>
  );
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
  if (!result) return <p className="text-sm text-ink-soft">{isFa ? "برای دیدن نتیجه، مواد یا نسخهٔ دستور را انتخاب کنید." : "Choose ingredients or a recipe variation to see results."}</p>;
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
      return <Surface variant="flat" key={label} className="min-w-0 border-2 border-border bg-surface p-3">
        <p className="text-xs text-ink-soft">{label}</p>
        <p className="mt-1 break-words font-mono text-lg font-bold" dir="ltr">{value === null ? "—" : `${format(value, isFa)} ${unit}`}</p>
      </Surface>;
    })}
  </div>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-line pb-3">
      <h2 className="font-display text-xl font-bold">{isFa ? "ارزش غذایی محاسبه‌شده" : "CALCULATED NUTRITION"}</h2>
      <Badge variant={complete ? "vertical" : "neutral"} size="sm" className="font-mono text-xs font-bold">
        {format(result.coverage.covered, isFa, 0)} / {format(result.coverage.total, isFa, 0)} {isFa ? "ماده با دادهٔ کالری" : "ingredients with calorie data"}
      </Badge>
    </div>
    <div className="space-y-2"><h3 className="text-sm font-bold">{isFa ? "کل دستور" : "WHOLE RECIPE"}</h3>{nutrientGrid(result.total)}</div>
    <div className="space-y-2"><h3 className="text-sm font-bold">{isFa ? "در هر پرس" : "PER SERVING"}</h3>{result.perServing ? nutrientGrid(result.perServing) : <Alert variant="neutral" className="bg-surface shadow-hard-xs"><AlertDescription className="w-full text-sm text-ink-soft">{isFa ? "تعداد پرس معتبر ثبت نشده است." : "A valid serving count is not available."}</AlertDescription></Alert>}</div>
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
    <section className="border-b-2 border-border bg-cream">
      <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-6 md:py-12">
        <CalculatorCollectionNav def={def} isFa={isFa} />
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{isFa ? def.descFa : def.descEn}</p>
      </div>
    </section>
    <section className="bg-surface-dim">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] md:py-12">
        <Surface variant="raised" className="h-fit min-w-0 space-y-5 border-2 border-border p-4 shadow-shadow sm:p-5 md:sticky md:top-[calc(var(--site-header-h)+1rem)]">
          <p className="font-pixel text-[9px] leading-relaxed text-ink">{isFa ? "ورودی‌ها" : "INPUTS"}</p>

          {isUnitConverter && <div className="space-y-4">
            <Field label={isFa ? "مقدار" : "AMOUNT"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="1000000" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} dir="ltr" /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label={isFa ? "از واحد" : "FROM"}><UnitSelect value={fromUnit} onChange={setFromUnit} isFa={isFa} units={unitOptionsFor(fromUnit)} /></Field><Field label={isFa ? "به واحد" : "TO"}><UnitSelect value={toUnit} onChange={setToUnit} isFa={isFa} units={unitOptionsFor(toUnit)} /></Field></div>
            <Field label={isFa ? "مادهٔ اولیه (برای تبدیل وزن و حجم)" : "INGREDIENT (FOR MASS ↔ VOLUME)"}>
              <FieldSelect
                dir={isFa ? "rtl" : "ltr"}
                value={ingredientId}
                onValueChange={setIngredientId}
                options={[
                  { value: "", label: isFa ? "بدون مادهٔ مشخص" : "No ingredient selected" },
                  ...unitIngredients.map((ingredient) => ({ value: ingredient.id, label: isFa ? ingredient.nameFa : ingredient.nameEn })),
                ]}
              />
            </Field>
            <Disclaimer>{isFa ? "تبدیل گرم به پیمانه/حجم به چگالی یا وزن پیمانهٔ همان ماده نیاز دارد. اگر دادهٔ معتبر نباشد نتیجه ساخته نمی‌شود؛ تبدیل‌های هم‌جنس دقیق‌اند." : "Mass-to-volume needs curated density or cup-weight data for that ingredient. Missing data is never guessed; same-dimension conversions are exact."}</Disclaimer>
          </div>}

          {isYield && <div className="space-y-4">
            <SegmentedTabs
              dir={isFa ? "rtl" : "ltr"}
              tone="vertical"
              ariaLabel={isFa ? "حالت محاسبه بازده" : "Yield calculation mode"}
              value={yieldMode}
              onValueChange={setYieldMode}
              options={[
                { value: "loss", label: isFa ? "درصد افت" : "LOSS %" },
                { value: "target", label: isFa ? "وزن نهایی" : "FINAL MASS" },
              ]}
            />
            <Field label={isFa ? "وزن اولیه (گرم)" : "STARTING MASS (G)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0.1" max="1000000" step="any" value={startG} onChange={(e) => setStartG(e.target.value)} dir="ltr" /></Field>
            {yieldMode === "loss" ? <Field label={isFa ? "افت تخمینی شما (٪)" : "YOUR ESTIMATED LOSS (%)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="99.9" step="any" value={lossPct} onChange={(e) => setLossPct(e.target.value)} dir="ltr" /></Field> : <Field label={isFa ? "وزن قابل‌استفادهٔ نهایی (گرم)" : "FINAL USABLE MASS (G)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0.1" max={startG} step="any" value={usableG} onChange={(e) => setUsableG(e.target.value)} dir="ltr" /></Field>}
            <Disclaimer>{isFa ? "افت مواد با نوع ماده، پاک‌کردن و روش کار فرق می‌کند. درصد عمومی فرض نشده؛ مقدار مناسبِ کار خودتان را وارد کنید." : "Yield depends on ingredient, trimming, and technique. No universal loss is assumed; enter your own estimate."}</Disclaimer>
          </div>}

          {isBeverage && <div className="space-y-4">
            <SegmentedTabs
              dir={isFa ? "rtl" : "ltr"}
              tone="vertical"
              ariaLabel={isFa ? "روش مقیاس‌گذاری" : "Scaling basis"}
              value={batchScaleMode}
              onValueChange={setBatchScaleMode}
              options={[
                { value: "servings", label: isFa ? "بر اساس تعداد پرس" : "By servings" },
                { value: "volume", label: isFa ? "بر اساس حجم" : "By volume" },
              ]}
            />
            {batchScaleMode === "servings" ? <div className="grid grid-cols-2 gap-3"><Field label={isFa ? "تعداد پرس مبنا" : "BASE SERVINGS"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="10000" step="1" value={baseServings} onChange={(e) => setBaseServings(e.target.value)} dir="ltr" /></Field><Field label={isFa ? "تعداد پرس هدف" : "TARGET SERVINGS"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="10000" step="1" value={targetServings} onChange={(e) => setTargetServings(e.target.value)} dir="ltr" /></Field></div> : <div className="grid grid-cols-2 gap-3"><Field label={isFa ? "حجم فعلی (میلی‌لیتر)" : "BASE VOLUME (ML)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0.1" max="1000000" step="any" value={baseVolumeMl} onChange={(e) => setBaseVolumeMl(e.target.value)} dir="ltr" /></Field><Field label={isFa ? "حجم هدف (میلی‌لیتر)" : "TARGET VOLUME (ML)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0.1" max="1000000" step="any" value={targetVolumeMl} onChange={(e) => setTargetVolumeMl(e.target.value)} dir="ltr" /></Field></div>}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{isFa ? "مواد دستور" : "INGREDIENTS"}</h2><Button type="button" variant="neutral" size="sm" className="duration-100" onClick={() => setBatchRows((rows) => [...rows, { id: `batch-${Date.now()}`, name: "", amount: "", unit: "ml" }])}><Plus size={15} aria-hidden />{isFa ? "افزودن" : "Add"}</Button></div>
              {batchRows.map((row) => <div key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_72px_72px_40px] items-center gap-1.5 rounded-base border-2 border-border bg-secondary-background p-1.5 sm:grid-cols-[minmax(0,1fr)_86px_80px_40px]">
                <Input className="h-11 px-2 font-mono text-xs font-bold focus:bg-cream" aria-label={isFa ? "نام ماده" : "Ingredient name"} placeholder={isFa ? "نام ماده" : "Ingredient"} value={row.name} onChange={(e) => setBatchRows((rows) => rows.map((item) => item.id === row.id ? { ...item, name: e.target.value } : item))} />
                <Input className="h-11 px-2 font-mono text-xs font-bold focus:bg-cream" aria-label={isFa ? "مقدار" : "Amount"} type="number" min="0" step="any" value={row.amount} onChange={(e) => setBatchRows((rows) => rows.map((item) => item.id === row.id ? { ...item, amount: e.target.value } : item))} dir="ltr" />
                <FieldSelect
                  ariaLabel={isFa ? "واحد" : "Unit"}
                  dir="ltr"
                  className="h-11 px-1.5 font-mono text-xs font-bold"
                  value={row.unit}
                  onValueChange={(next) => setBatchRows((rows) => rows.map((item) => item.id === row.id ? { ...item, unit: next } : item))}
                  options={["ml", "l", "g", "kg", "cup", "tsp", "tbsp", "piece"].map((unit) => ({ value: unit, label: unit }))}
                />
                <Button type="button" size="icon" variant="neutral" aria-label={isFa ? "حذف ماده" : "Remove ingredient"} disabled={batchRows.length === 1} className="size-11 min-h-11 bg-cream duration-100 sm:size-10 sm:min-h-10" onClick={() => setBatchRows((rows) => rows.filter((item) => item.id !== row.id))}><Trash2 size={15} aria-hidden /></Button>
              </div>)}
            </div>
            <Disclaimer>{isFa ? "مقیاس بر اساس تعداد پرس یا حجم خروجی، خطی است؛ حجم واقعی ممکن است با جمع حجم مواد یکی نباشد. برای حجم‌های بالا، غلظت نهایی و حل‌شدن مواد را جداگانه بررسی کنید." : "Scaling by servings or target output volume is linear; actual yield may differ from the sum of ingredient volumes. For large batches, verify final concentration and dissolution separately."}</Disclaimer>
          </div>}

          {isExtraction && <div className="space-y-4">
            <Field label={isFa ? "قهوهٔ خشک (گرم)" : "DRY COFFEE DOSE (G)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="500" step="any" value={dose} onChange={(e) => setDose(e.target.value)} dir="ltr" /></Field>
            <Field label={isFa ? "وزن نوشیدنی دم‌شده (گرم)" : "BREWED BEVERAGE MASS (G)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="5000" step="any" value={beverage} onChange={(e) => setBeverage(e.target.value)} dir="ltr" /></Field>
            <Field label="TDS (%)"><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="10" step="0.01" value={tds} onChange={(e) => setTds(e.target.value)} dir="ltr" /></Field>
            <Disclaimer>{isFa ? "TDS باید با رفراکتومتر اندازه‌گیری شده باشد. نتیجه تخمینی است و برای محاسبه از وزن نوشیدنی خروجی استفاده می‌کند، نه آب ورودی." : "TDS must be measured with a refractometer. This is an estimate based on brewed beverage mass, not brew-water input."}</Disclaimer>
          </div>}

          {isPan && <div className="space-y-4">
            <PanFields title={isFa ? "قالب فعلی دستور" : "RECIPE PAN"} value={fromPan} onChange={setFromPan} isFa={isFa} />
            <PanFields title={isFa ? "قالب جایگزین" : "REPLACEMENT PAN"} value={toPan} onChange={setToPan} isFa={isFa} />
            <Disclaimer>{isFa ? "ضریب بر اساس مساحت کف و با فرض عمق یکسان است. برای شکل‌ها یا عمق‌های متفاوت، نتیجه تقریبی است و زمان پخت را پیش‌بینی نمی‌کند." : "The factor uses base area and assumes equal depth. Different shapes/depths add uncertainty; it does not predict baking time."}</Disclaimer>
          </div>}

          {isNutrition && nutritionPayload && <div className="space-y-4">
            <SegmentedTabs
              dir={isFa ? "rtl" : "ltr"}
              tone="vertical"
              ariaLabel={isFa ? "روش ورود اطلاعات" : "Input mode"}
              value={nutritionMode}
              onValueChange={setNutritionMode}
              options={[
                { value: "recipe", label: isFa ? "انتخاب دستور" : "Choose recipe" },
                { value: "ingredients", label: isFa ? "ورود مواد" : "Enter ingredients" },
              ]}
            />
            {nutritionMode === "recipe" ? <>
              <Field label={isFa ? "جست‌وجوی دستور یا غذا" : "SEARCH RECIPES"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="search" value={recipeQuery} onChange={(e) => setRecipeQuery(e.target.value)} placeholder={isFa ? "نام دستور را بنویسید…" : "Type a recipe name…"} dir={isFa ? "rtl" : "ltr"} /></Field>
              <Field label={isFa ? "دستور" : "RECIPE"}>
                <FieldSelect
                  dir={isFa ? "rtl" : "ltr"}
                  value={selectedRecipeSlug}
                  onValueChange={(nextSlug) => { const next = allNutritionRecipes.find((recipe) => recipe.slug === nextSlug); setSelectedRecipeSlug(nextSlug); setSelectedVariationSlug(next?.variations[0]?.slug ?? ""); }}
                  options={recipeSelectOptions.length ? recipeSelectOptions.map((recipe) => ({ value: recipe.slug, label: isFa ? recipe.titleFa : recipe.titleEn })) : [{ value: "", label: isFa ? "دستور قابل‌دسترسی پیدا نشد" : "No accessible recipes found" }]}
                />
              </Field>
              {visibleRecipeSearchState === "loading" && <p aria-live="polite" className="text-xs text-ink-soft">{isFa ? "در حال جست‌وجو…" : "Searching…"}</p>}
              {visibleRecipeSearchState === "error" && <p role="status" className="text-xs text-brand-deep">{isFa ? "جست‌وجو انجام نشد. دوباره تلاش کنید." : "Search failed. Please try again."}</p>}
              {normalizedRecipeQuery.length >= 2 && visibleRecipeSearchState === "idle" && searchRecipesFor === normalizedRecipeQuery && searchRecipes.length === 0 && <p className="text-xs text-ink-soft">{isFa ? "دستور قابل‌دسترسی با این نام پیدا نشد." : "No accessible recipe matched this search."}</p>}
              {selectedRecipe && <Field label={isFa ? "نسخه" : "VARIATION"}>
                <FieldSelect
                  dir={isFa ? "rtl" : "ltr"}
                  value={selectedVariationSlug}
                  onValueChange={setSelectedVariationSlug}
                  options={selectedRecipe.variations.map((variation) => ({ value: variation.slug, label: isFa ? variation.nameFa : variation.nameEn }))}
                />
              </Field>}
              <p className="text-xs text-ink-soft">{isFa ? `تعداد پرس دستور: ${currentVariation?.servings ? format(currentVariation.servings, isFa, 0) : "نامشخص"}` : `Recipe servings: ${currentVariation?.servings ?? "unknown"}`}</p>
            </> : <>
              <Field label={isFa ? "تعداد پرس" : "SERVINGS"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="10000" step="1" value={manualServings} onChange={(e) => setManualServings(e.target.value)} dir="ltr" /></Field>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{isFa ? "مواد" : "INGREDIENTS"}</h2><Button type="button" variant="neutral" size="sm" className="duration-100" onClick={() => setNutritionRows((rows) => [...rows, { id: `nutrition-${Date.now()}`, ingredientId: "", amount: "", unit: "g" }])}><Plus size={15} aria-hidden />{isFa ? "افزودن" : "Add"}</Button></div>
                {nutritionRows.map((row) => <div key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_70px_68px_40px] items-center gap-1.5 rounded-base border-2 border-border bg-secondary-background p-1.5 sm:grid-cols-[minmax(0,1fr)_82px_78px_40px]">
                  <FieldSelect
                    ariaLabel={isFa ? "ماده" : "Ingredient"}
                    dir={isFa ? "rtl" : "ltr"}
                    className="h-11 px-1.5 font-mono text-xs font-bold"
                    value={row.ingredientId}
                    onValueChange={(next) => setNutritionRows((rows) => rows.map((item) => item.id === row.id ? { ...item, ingredientId: next } : item))}
                    options={[{ value: "", label: isFa ? "انتخاب ماده" : "Choose" }, ...nutritionPayload.ingredients.map((ingredient) => ({ value: ingredient.id, label: isFa ? ingredient.nameFa : ingredient.nameEn }))]}
                  />
                  <Input aria-label={isFa ? "مقدار" : "Amount"} className="h-11 px-1.5 font-mono text-xs font-bold focus:bg-cream" type="number" min="0" step="any" value={row.amount} onChange={(e) => setNutritionRows((rows) => rows.map((item) => item.id === row.id ? { ...item, amount: e.target.value } : item))} dir="ltr" />
                  <FieldSelect
                    ariaLabel={isFa ? "واحد" : "Unit"}
                    dir="ltr"
                    className="h-11 px-1.5 font-mono text-xs font-bold"
                    value={row.unit}
                    onValueChange={(next) => setNutritionRows((rows) => rows.map((item) => item.id === row.id ? { ...item, unit: next as UnitKey } : item))}
                    options={[...MASS_UNITS, ...VOLUME_UNITS, "piece" as UnitKey].map((unit) => ({ value: unit, label: unit }))}
                  />
                  <Button type="button" size="icon" variant="neutral" aria-label={isFa ? "حذف ماده" : "Remove ingredient"} disabled={nutritionRows.length === 1} className="size-11 min-h-11 bg-cream duration-100 sm:size-10 sm:min-h-10" onClick={() => setNutritionRows((rows) => rows.filter((item) => item.id !== row.id))}><Trash2 size={15} aria-hidden /></Button>
                </div>)}
              </div>
              <p className="text-xs leading-6 text-ink-soft">{isFa ? "برای تبدیل پیمانه یا عدد به گرم، دادهٔ وزن/چگالی همان ماده لازم است؛ اگر موجود نباشد آن ماده در جمع تغذیه‌ای محاسبه نمی‌شود." : "Cup or piece amounts need that ingredient’s curated weight/density. If it is missing, the ingredient is excluded and disclosed."}</p>
            </>}
          </div>}

          <SectionActionLink
            href="/tools"
            label={isFa ? "همهٔ ابزارها" : "All tools"}
            isFa={isFa}
            intent="back-hub"
            size="sm"
            className="no-print"
          />
        </Surface>

        <div className="min-w-0 space-y-5">
          {isUnitConverter && <Card className="tool-card gap-4 border-2 border-border bg-cream p-4 shadow-shadow sm:p-5">
            <h2 className="font-display text-xl font-bold">{isFa ? "نتیجهٔ تبدیل" : "CONVERSION RESULT"}</h2>
            {conversion ? <Surface variant="flat" className="border-2 border-border bg-surface p-5"><p className="break-words font-mono text-3xl font-bold sm:text-4xl" dir="ltr">{format(conversion.amount, isFa, 4)} <span className="text-xl">{unitLabel(conversion.unit, isFa)}</span></p>{conversion.approximate && <Badge variant="mustard" size="sm" className="mt-3 font-body text-xs font-bold normal-case tracking-normal">{isFa ? "تقریبی · وابسته به ماده" : "Approximate · ingredient-dependent"}</Badge>}</Surface> : <Alert variant="neutral" className="bg-surface shadow-hard-xs"><AlertDescription className="w-full text-sm leading-7 text-ink-soft">{isFa ? "این تبدیل با دادهٔ موجود ممکن نیست. برای وزن به حجم، ماده‌ای با چگالی یا وزن پیمانهٔ ثبت‌شده انتخاب کنید." : "This conversion is unavailable with current data. For mass-to-volume, choose an ingredient with curated density or cup weight."}</AlertDescription></Alert>}
          </Card>}

          {isYield && <ResultCard title={isFa ? "بازده محاسبه‌شده" : "CALCULATED YIELD"}>{yieldResult ? <Metrics items={[[isFa ? "وزن اولیه" : "Starting mass", yieldResult.startG, isFa ? "گرم" : "g"], [isFa ? "مقدار قابل‌استفاده" : "Usable mass", yieldResult.usableG, isFa ? "گرم" : "g"], [isFa ? "افت" : "Loss", yieldResult.lostG, isFa ? "گرم" : "g"], [isFa ? "درصد افت" : "Loss", yieldResult.lossPercent, "%"]]} isFa={isFa} /> : <Invalid isFa={isFa} />}</ResultCard>}

          {isBeverage && <ResultCard title={isFa ? "مقدارهای مقیاس‌شده" : "SCALED BATCH"}>{batchResult ? <><div className="mb-3 rounded-base border-2 border-border bg-[var(--vertical-primary)] p-3 font-mono font-bold text-[var(--vertical-text)]">×{format(batchResult.factor, isFa, 3)} · {batchResult.basis === "servings" ? (isFa ? `${batchResult.targetServings === null ? "—" : format(batchResult.targetServings, isFa, 0)} پرس` : `${batchResult.targetServings ?? "—"} servings`) : (isFa ? `${batchResult.targetVolumeMl === null ? "—" : format(batchResult.targetVolumeMl, isFa, 0)} میلی‌لیتر` : `${batchResult.targetVolumeMl ?? "—"} ml`)}</div><div className="divide-y-2 divide-line rounded-base border-2 border-border bg-surface">{batchResult.ingredients.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><span className="font-semibold">{row.name}</span><bdi dir="ltr" className="font-mono font-bold">{format(row.scaledAmount, isFa, 3)} {row.unit}</bdi></div>)}</div></> : <Invalid isFa={isFa} />}</ResultCard>}

          {isExtraction && <ResultCard title={isFa ? "بازده عصاره‌گیری تخمینی" : "ESTIMATED EXTRACTION YIELD"}>{extraction ? <><div className="rounded-base border-2 border-border bg-[var(--vertical-primary)] p-5 text-center text-[var(--vertical-text)]"><p className="font-mono text-4xl font-bold" dir="ltr">{format(extraction.extractionYieldPercent, isFa)}%</p><p className="mt-2 text-sm">{isFa ? "بازده عصاره‌گیری" : "Extraction yield"}</p></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><Metric label={isFa ? "مواد جامد حل‌شده" : "DISSOLVED SOLIDS"} value={`${format(extraction.dissolvedSolidsG, isFa)} ${isFa ? "گرم" : "g"}`} /><Metric label={isFa ? "بازهٔ مرجع رایج" : "COMMON REFERENCE BAND"} value={extraction.referenceBand === "within" ? "18–22%" : extraction.referenceBand === "below" ? (isFa ? "کمتر از ۱۸٪" : "Below 18%") : (isFa ? "بیشتر از ۲۲٪" : "Above 22%")} /></div><p className="mt-4 text-xs leading-6 text-ink-soft">{isFa ? "بازهٔ ۱۸ تا ۲۲ درصد فقط یک مرجع آموزشی رایج است، نه معیار قطعی کیفیت؛ عدد به دقت رفراکتومتر، نمونه‌گیری و روش دم‌آوری وابسته است." : "18–22% is a common educational reference band, not a definitive quality score. The result depends on refractometer accuracy, sampling, and brew method."}</p></> : <Invalid isFa={isFa} />}</ResultCard>}

          {isPan && <ResultCard title={isFa ? "مقایسهٔ سطح کف قالب" : "PAN BASE AREA COMPARISON"}>{panResult ? <><div className="grid gap-3 sm:grid-cols-2"><Metric label={isFa ? "مساحت قالب دستور" : "RECIPE PAN AREA"} value={`${format(panResult.fromArea, isFa)} cm²`} /><Metric label={isFa ? "مساحت قالب جایگزین" : "REPLACEMENT PAN AREA"} value={`${format(panResult.toArea, isFa)} cm²`} /></div><div className="mt-4 rounded-base border-2 border-border bg-[var(--vertical-primary)] p-4 text-center text-[var(--vertical-text)]"><p className="font-mono text-3xl font-bold" dir="ltr">×{format(panResult.factor, isFa, 3)}</p><p className="mt-1 text-sm">{isFa ? "ضریب پیشنهادی برای مقیاس مواد" : "Suggested ingredient scaling factor"}</p></div></> : <Invalid isFa={isFa} />}</ResultCard>}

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
  return (
    <Card className="tool-card gap-4 border-2 border-border bg-cream p-4 shadow-shadow sm:p-5">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {children}
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Surface variant="flat" className="min-w-0 border-2 border-border bg-secondary-background p-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 break-words font-mono text-lg font-bold" dir="ltr">{value}</p>
    </Surface>
  );
}

function Metrics({ items, isFa }: { items: Array<[string, number, string]>; isFa: boolean }) {
  return <div className="grid gap-3 sm:grid-cols-2">{items.map(([label, value, unit]) => <Metric key={label} label={label} value={`${format(value, isFa)} ${unit}`} />)}</div>;
}

function Invalid({ isFa }: { isFa: boolean }) {
  return (
    <Alert variant="neutral" className="bg-secondary-background shadow-hard-xs">
      <AlertDescription className="w-full text-sm leading-7 text-ink-soft">
        {isFa ? "مقدارهای ورودی را بررسی کنید؛ عدد نامعتبر یا بازهٔ غیرممکن نتیجه‌ای نشان نمی‌دهد." : "Check the input values. Invalid or impossible ranges do not produce a result."}
      </AlertDescription>
    </Alert>
  );
}

function PanFields({ title, value, onChange, isFa }: { title: string; value: PanDimensions; onChange: (value: PanDimensions) => void; isFa: boolean }) {
  const shapeLabel: Record<PanShape, string> = { round: isFa ? "گرد" : "Round", square: isFa ? "مربع" : "Square", rectangular: isFa ? "مستطیل" : "Rectangle" };
  const isRect = value.shape === "rectangular";
  const set = (patch: Partial<PanDimensions>) => onChange({ ...value, ...patch });
  return <fieldset className="space-y-3 rounded-base border-2 border-border bg-secondary-background p-3"><legend className="px-1 text-sm font-bold">{title}</legend>
    <Field label={isFa ? "شکل" : "SHAPE"}>
      <FieldSelect
        dir={isFa ? "rtl" : "ltr"}
        value={value.shape}
        onValueChange={(next) => { const shape = next as PanShape; onChange({ shape, widthCm: value.widthCm || (shape === "round" ? 23 : 20), ...(shape === "rectangular" ? { lengthCm: value.lengthCm || 30 } : {}) }); }}
        options={[
          { value: "round", label: shapeLabel.round },
          { value: "square", label: shapeLabel.square },
          { value: "rectangular", label: shapeLabel.rectangular },
        ]}
      />
    </Field>
    <div className={cn("grid gap-3", isRect ? "grid-cols-2" : "grid-cols-1")}>
      <Field label={isFa ? (value.shape === "round" ? "قطر (سانتی‌متر)" : "عرض / ضلع (سانتی‌متر)") : (value.shape === "round" ? "DIAMETER (CM)" : "WIDTH / SIDE (CM)")}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0.1" max="200" step="any" value={value.widthCm} onChange={(e) => set({ widthCm: num(e.target.value) ?? 0 })} dir="ltr" /></Field>
      {isRect && <Field label={isFa ? "طول (سانتی‌متر)" : "LENGTH (CM)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0.1" max="300" step="any" value={value.lengthCm ?? ""} onChange={(e) => set({ lengthCm: num(e.target.value) ?? 0 })} dir="ltr" /></Field>}
    </div>
  </fieldset>;
}
