"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Pause, Play, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { SectionActionLink } from "@/components/retro/action-link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldSelect } from "@/components/ui/field-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SegmentedTabs } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Surface } from "@/components/ui/surface";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import { localizeDigits } from "@/lib/design/numbers";
import { calculateIngredientServings } from "@/lib/tools/ingredient-servings-math";
import { brewTimerDuration, brewTimerStageAt, BREW_TIMER_PRESETS } from "@/lib/tools/coffee-brew-timer";
import { calculateNutritionPerServing } from "@/lib/tools/nutrition-per-serving-math";
import { calculateBeverageDilution, calculateSyrup } from "@/lib/tools/syrup-dilution-math";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";
import { CalculatorCollectionNav } from "@/components/retro/calculator-collection-nav";

const asNumber = (value: string) => value.trim() === "" ? null : Number(value.replace(",", "."));

function fmt(value: number, isFa: boolean, digits = 1): string {
  return localizeDigits(value.toLocaleString(isFa ? "fa-IR" : "en-US", { maximumFractionDigits: digits }), isFa ? "fa" : "en");
}

function fmtClock(seconds: number, isFa: boolean): string {
  const clock = `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  return localizeDigits(clock, isFa ? "fa" : "en");
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Label className="block min-w-0 space-y-1.5">
      <span className="block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      {children}
    </Label>
  );
}

export function SpecializedToolCalculator({ def }: { def: CalculatorDefinition }) {
  const { isFa } = useLanguage();
  const { getVertical } = useContent();
  const verticalColor = getVerticalColor(getVertical(def.vertical)?.color ?? (def.vertical === "drinks" ? "blue" : "mustard"));
  const [totalKcal, setTotalKcal] = useState("");
  const [nutritionServings, setNutritionServings] = useState("4");
  const [proteinG, setProteinG] = useState("");
  const [carbsG, setCarbsG] = useState("");
  const [fatG, setFatG] = useState("");
  const [fiberG, setFiberG] = useState("");

  const [baseServings, setBaseServings] = useState("4");
  const [targetServings, setTargetServings] = useState("2");
  const [ingredients, setIngredients] = useState([{ id: "ingredient-1", name: "", amount: "", unit: "g" }]);

  const [timerMethod, setTimerMethod] = useState<"v60" | "french-press">("v60");
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const elapsedRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const timerPreset = BREW_TIMER_PRESETS.find((preset) => preset.key === timerMethod) ?? BREW_TIMER_PRESETS[0];
  const timerDuration = brewTimerDuration(timerPreset);
  const timerStage = brewTimerStageAt(timerPreset, elapsed);
  const currentStage = timerPreset.stages[timerStage];
  const stageStart = timerPreset.stages.slice(0, timerStage).reduce((total, stage) => total + stage.durationSeconds, 0);
  const stageRemaining = timerPreset.stages[timerStage].durationSeconds - (elapsed - stageStart);

  const [syrupMode, setSyrupMode] = useState<"syrup" | "dilute">("syrup");
  const [syrupMass, setSyrupMass] = useState("500");
  const [syrupBrix, setSyrupBrix] = useState("50");
  const [concentrateMass, setConcentrateMass] = useState("200");
  const [sourceBrix, setSourceBrix] = useState("60");
  const [targetBrix, setTargetBrix] = useState("12");

  useEffect(() => {
    if (!running) return;
    startedAtRef.current = Date.now() - elapsedRef.current * 1000;
    const id = window.setInterval(() => {
      const startedAt = startedAtRef.current ?? Date.now();
      const next = Math.min(timerDuration, Math.floor((Date.now() - startedAt) / 1000));
      elapsedRef.current = next;
      setElapsed(next);
      if (next >= timerDuration) setRunning(false);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, timerDuration]);

  const nutrition = useMemo(() => {
    const kcal = asNumber(totalKcal);
    const servings = asNumber(nutritionServings);
    const macros = [proteinG, carbsG, fatG, fiberG].map(asNumber);
    if (kcal === null || servings === null) return null;
    return calculateNutritionPerServing({
      totalKcal: kcal,
      servings,
      proteinG: macros[0],
      carbsG: macros[1],
      fatG: macros[2],
      fiberG: macros[3],
    });
  }, [totalKcal, nutritionServings, proteinG, carbsG, fatG, fiberG]);

  const scaledIngredients = useMemo(() => {
    const base = asNumber(baseServings);
    const target = asNumber(targetServings);
    if (base === null || target === null) return null;
    return calculateIngredientServings({
      baseServings: base,
      targetServings: target,
      ingredients: ingredients.map((row) => ({
        id: row.id,
        name: row.name,
        amount: asNumber(row.amount) ?? Number.NaN,
        unit: row.unit,
      })),
    });
  }, [baseServings, targetServings, ingredients]);

  const syrupResult = useMemo(() => {
    const mass = asNumber(syrupMass);
    const brix = asNumber(syrupBrix);
    return mass === null || brix === null ? null : calculateSyrup({ totalMassG: mass, targetBrix: brix });
  }, [syrupMass, syrupBrix]);

  const dilutionResult = useMemo(() => {
    const mass = asNumber(concentrateMass);
    const source = asNumber(sourceBrix);
    const target = asNumber(targetBrix);
    return mass === null || source === null || target === null
      ? null
      : calculateBeverageDilution({ concentrateMassG: mass, sourceBrix: source, targetBrix: target });
  }, [concentrateMass, sourceBrix, targetBrix]);

  function resetTimer() {
    elapsedRef.current = 0;
    startedAtRef.current = null;
    setElapsed(0);
    setRunning(false);
  }

  const isNutrition = def.mathKind === "nutrition-serving";
  const isIngredients = def.mathKind === "ingredient-serving";
  const isTimer = def.mathKind === "coffee-timer";
  const isSyrup = def.mathKind === "syrup-dilution";
  return (
    <div {...verticalColor.data} className="tool-page flex flex-1 flex-col">
      <Breadcrumbs items={[
        { label: isFa ? "ابزارهای آشپزخانه" : "KITCHEN TOOLS", to: "/tools" },
        { label: isFa ? def.nameFa : def.nameEn },
      ]} />
      <ToolPrintStyle />
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <CalculatorCollectionNav def={def} isFa={isFa} />
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{isFa ? def.nameFa : def.nameEn}</h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{isFa ? def.descFa : def.descEn}</p>
        </div>
      </section>

      <section className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] md:py-12">
          <Surface variant="raised" className="h-fit min-w-0 space-y-5 border-2 border-border p-4 shadow-shadow sm:p-5 md:sticky md:top-[calc(var(--site-header-h)+1rem)]">
            <p className="font-pixel text-[9px] leading-relaxed text-ink">{isFa ? "ورودی‌ها" : "INPUTS"}</p>

            {isNutrition && (
              <div className="space-y-4">
                <Field label={isFa ? "کالری کل دستور (کیلوکالری)" : "TOTAL RECIPE ENERGY (KCAL)"}>
                  <Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="10000000" step="1" inputMode="decimal" value={totalKcal} onChange={(event) => setTotalKcal(event.target.value)} dir="ltr" />
                </Field>
                <Field label={isFa ? "تعداد پرس" : "NUMBER OF SERVINGS"}>
                  <Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="10000" step="1" inputMode="numeric" value={nutritionServings} onChange={(event) => setNutritionServings(event.target.value)} dir="ltr" />
                </Field>
                <div className="border-t-2 border-line pt-4">
                  <p className="mb-3 text-sm font-bold">{isFa ? "مواد مغذی کل (اختیاری)" : "BATCH MACROS (OPTIONAL)"}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {([
                      [proteinG, setProteinG, isFa ? "پروتئین (گرم)" : "Protein (g)"],
                      [carbsG, setCarbsG, isFa ? "کربوهیدرات (گرم)" : "Carbs (g)"],
                      [fatG, setFatG, isFa ? "چربی (گرم)" : "Fat (g)"],
                      [fiberG, setFiberG, isFa ? "فیبر (گرم)" : "Fiber (g)"],
                    ] as const).map(([value, setter, label]) => (
                      <Field key={label} label={label}>
                        <Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" step="0.1" inputMode="decimal" value={value} onChange={(event) => setter(event.target.value)} dir="ltr" />
                      </Field>
                    ))}
                  </div>
                </div>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa ? "این ابزار مقدار کل واردشده را مساوی بین پرس‌ها تقسیم می‌کند؛ کالری را از روی درشت‌مغذی‌ها حدس نمی‌زند. برای دستورهای سایت، اطلاعات تغذیه‌ای هر نسخه بر اساس مواد اولیهٔ همان نسخه محاسبه می‌شود." : "This divides entered batch totals evenly; it does not guess calories from macros. Published recipe nutrition is calculated separately from ingredient data."}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {isIngredients && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={isFa ? "تعداد پرس فعلی" : "CURRENT SERVINGS"}>
                    <Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="10000" step="1" inputMode="numeric" value={baseServings} onChange={(event) => setBaseServings(event.target.value)} dir="ltr" />
                  </Field>
                  <Field label={isFa ? "تعداد پرس دلخواه" : "TARGET SERVINGS"}>
                    <Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="10000" step="1" inputMode="numeric" value={targetServings} onChange={(event) => setTargetServings(event.target.value)} dir="ltr" />
                  </Field>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{isFa ? "مواد دستور" : "RECIPE INGREDIENTS"}</p>
                    <Button type="button" variant="neutral" size="sm" className="gap-1.5 bg-cream px-3 font-body text-xs font-bold normal-case tracking-normal duration-100" onClick={() => setIngredients((rows) => [...rows, { id: `ingredient-${Date.now()}`, name: "", amount: "", unit: "g" }])}>
                      <Plus className="size-3.5" aria-hidden />
                      {isFa ? "افزودن ماده" : "Add row"}
                    </Button>
                  </div>
                  {ingredients.map((row) => (
                    <div key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_72px_80px_44px] items-center gap-2 rounded-base border-2 border-border bg-secondary-background p-2 sm:grid-cols-[minmax(0,1fr)_76px_82px_40px]">
                      <Input className="h-11 px-2 font-mono text-xs font-bold focus:bg-cream" aria-label={isFa ? "نام ماده" : "Ingredient name"} placeholder={isFa ? "نام ماده" : "Ingredient"} value={row.name} onChange={(event) => setIngredients((rows) => rows.map((item) => item.id === row.id ? { ...item, name: event.target.value } : item))} />
                      <Input className="h-11 px-2 font-mono text-xs font-bold focus:bg-cream" aria-label={isFa ? "مقدار" : "Amount"} type="number" min="0" step="0.1" inputMode="decimal" placeholder="0" value={row.amount} onChange={(event) => setIngredients((rows) => rows.map((item) => item.id === row.id ? { ...item, amount: event.target.value } : item))} dir="ltr" />
                      <FieldSelect
                        ariaLabel={isFa ? "واحد ماده" : "Ingredient unit"}
                        dir="ltr"
                        className="h-11 px-2 font-mono text-xs font-bold"
                        value={row.unit}
                        onValueChange={(next) => setIngredients((rows) => rows.map((item) => item.id === row.id ? { ...item, unit: next } : item))}
                        options={[
                          { value: "g", label: "g" },
                          { value: "ml", label: "ml" },
                          { value: "cup", label: "cup" },
                          { value: "pc", label: "pc" },
                        ]}
                      />
                      <Button type="button" size="icon" variant="neutral" aria-label={isFa ? "حذف ماده" : "Remove ingredient"} disabled={ingredients.length === 1} onClick={() => setIngredients((rows) => rows.filter((item) => item.id !== row.id))} className="size-11 min-h-11 bg-cream text-ink duration-100 sm:size-10 sm:min-h-10"><Trash2 size={16} aria-hidden /></Button>
                    </div>
                  ))}
                </div>
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa ? "مقدار هر ماده را در واحد خود دستور وارد کنید؛ ابزار فقط متناسب با تعداد پرس مقیاس می‌کند و واحد یا چگالی مواد را تبدیل نمی‌کند." : "Enter each amount in its recipe unit. This scales quantities by servings and does not convert units or ingredient density."}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {isTimer && (
              <div className="space-y-4">
                <Field label={isFa ? "روش دم‌آوری" : "BREW METHOD"}>
                  <FieldSelect
                    dir={isFa ? "rtl" : "ltr"}
                    value={timerMethod}
                    onValueChange={(next) => { setTimerMethod(next as "v60" | "french-press"); resetTimer(); }}
                    options={BREW_TIMER_PRESETS.map((preset) => ({ value: preset.key, label: isFa ? preset.nameFa : preset.nameEn }))}
                  />
                </Field>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <Surface variant="flat" className="border-2 border-border bg-surface p-2"><p className="text-[10px] text-ink-soft">{isFa ? "قهوه" : "COFFEE"}</p><bdi className="font-mono font-bold">{fmt(timerPreset.coffeeG, isFa, 0)} g</bdi></Surface>
                  <Surface variant="flat" className="border-2 border-border bg-surface p-2"><p className="text-[10px] text-ink-soft">{isFa ? "آب" : "WATER"}</p><bdi className="font-mono font-bold">{fmt(timerPreset.waterG, isFa, 0)} g</bdi></Surface>
                  <Surface variant="flat" className="border-2 border-border bg-surface p-2"><p className="text-[10px] text-ink-soft">{isFa ? "دما" : "TEMP"}</p><bdi className="font-mono font-bold">{fmt(timerPreset.temperatureC, isFa, 0)}°C</bdi></Surface>
                </div>
                <p className="text-xs leading-6 text-ink-soft">{isFa ? "مقادیر، نقطهٔ شروع هر روش‌اند؛ نسبت و آسیاب را با قهوه و ذائقه‌تان تنظیم کنید." : "These are starting points; adjust ratio and grind to your coffee and taste."}</p>
              </div>
            )}

            {isSyrup && (
              <div className="space-y-4">
                <SegmentedTabs
                  dir={isFa ? "rtl" : "ltr"}
                  tone="vertical"
                  ariaLabel={isFa ? "حالت محاسبه شربت" : "Syrup calculation mode"}
                  value={syrupMode}
                  onValueChange={setSyrupMode}
                  options={[
                    { value: "syrup", label: isFa ? "ساخت شربت" : "MAKE SYRUP" },
                    { value: "dilute", label: isFa ? "رقیق‌سازی" : "DILUTE" },
                  ]}
                />
                {syrupMode === "syrup" ? (
                  <>
                    <Field label={isFa ? "وزن نهایی شربت (گرم)" : "FINAL SYRUP MASS (G)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="1000000" step="1" value={syrupMass} onChange={(event) => setSyrupMass(event.target.value)} dir="ltr" /></Field>
                    <Field label={isFa ? "بریکس هدف (درصد وزنی)" : "TARGET BRIX (MASS %)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="72" step="0.1" value={syrupBrix} onChange={(event) => setSyrupBrix(event.target.value)} dir="ltr" /></Field>
                  </>
                ) : (
                  <>
                    <Field label={isFa ? "وزن کنسانتره (گرم)" : "CONCENTRATE MASS (G)"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="1" max="1000000" step="1" value={concentrateMass} onChange={(event) => setConcentrateMass(event.target.value)} dir="ltr" /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={isFa ? "بریکس فعلی" : "SOURCE BRIX"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="100" step="0.1" value={sourceBrix} onChange={(event) => setSourceBrix(event.target.value)} dir="ltr" /></Field>
                      <Field label={isFa ? "بریکس هدف" : "TARGET BRIX"}><Input className="font-mono text-sm font-bold focus:bg-cream" type="number" min="0" max="100" step="0.1" value={targetBrix} onChange={(event) => setTargetBrix(event.target.value)} dir="ltr" /></Field>
                    </div>
                  </>
                )}
                <Alert variant="neutral" className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft shadow-hard-xs">
                  <AlertDescription className="w-full">
                    {isFa ? "بریکس در نوشیدنی واقعی تقریبی است؛ اسید، پالپ، الکل و مواد محلول دیگر روی خوانش اثر می‌گذارند. این محاسبه فقط موازنهٔ جرمی با آب را می‌دهد و ایمنی یا ماندگاری را تعیین نمی‌کند." : "Brix is approximate in real beverages: acids, pulp, alcohol, and other dissolved solids affect readings. This is a water-only mass balance, not a safety or shelf-life calculation."}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            <Button type="button" variant="neutral" className="no-print min-h-11 w-full justify-center gap-2 font-body text-xs font-bold normal-case tracking-normal duration-100" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden />
              {isFa ? "چاپ" : "Print"}
            </Button>
            <SectionActionLink
              href="/tools"
              label={isFa ? "همهٔ ابزارها" : "All tools"}
              isFa={isFa}
              intent="back-hub"
              size="sm"
              className="no-print"
            />
          </Surface>

          <div className="min-w-0">
            {isNutrition && (
              <Card className="tool-card gap-4 border-2 border-border bg-cream p-4 shadow-shadow sm:p-5">
                <h2 className="font-display text-xl font-bold">{isFa ? "ارزش غذایی هر پرس" : "PER-SERVING NUTRITION"}</h2>
                {nutrition ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([
                      [isFa ? "انرژی" : "Energy", nutrition.perServing.kcal, isFa ? "کیلوکالری" : "kcal"],
                      [isFa ? "پروتئین" : "Protein", nutrition.perServing.proteinG, isFa ? "گرم" : "g"],
                      [isFa ? "کربوهیدرات" : "Carbohydrate", nutrition.perServing.carbsG, isFa ? "گرم" : "g"],
                      [isFa ? "چربی" : "Fat", nutrition.perServing.fatG, isFa ? "گرم" : "g"],
                      [isFa ? "فیبر" : "Fiber", nutrition.perServing.fiberG, isFa ? "گرم" : "g"],
                    ] as const).filter(([, value]) => value !== null).map(([label, value, unit]) => (
                      <Surface variant="flat" key={label} className="border-2 border-border bg-surface p-4">
                        <p className="text-sm text-ink-soft">{label}</p>
                        <p className="mt-2 font-mono text-3xl font-bold text-ink" dir="ltr">{fmt(value as number, isFa)} {unit}</p>
                      </Surface>
                    ))}
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="مقدار کالری و تعداد پرس را وارد کنید." textEn="Enter total calories and the number of servings." />}
              </Card>
            )}

            {isIngredients && (
              <Card className="tool-card gap-4 border-2 border-border bg-cream p-4 shadow-shadow sm:p-5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-xl font-bold">{isFa ? "مقدار مواد" : "SCALED INGREDIENTS"}</h2>
                  {scaledIngredients && <Badge variant="vertical" size="sm" className="font-mono text-xs font-bold" dir="ltr">×{fmt(scaledIngredients.scale, isFa, 2)}</Badge>}
                </div>
                {scaledIngredients ? (
                  <Table className="min-w-[460px] text-sm">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="p-3">{isFa ? "ماده" : "Ingredient"}</TableHead>
                        <TableHead className="p-3">{isFa ? "برای یک پرس" : "Per serving"}</TableHead>
                        <TableHead className="p-3">{isFa ? `برای ${fmt(scaledIngredients.targetServings, isFa, 0)} پرس` : `For ${scaledIngredients.targetServings} servings`}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scaledIngredients.rows.map((row) => (
                        <TableRow key={row.id} className="odd:bg-cream even:bg-surface">
                          <TableCell className="p-3 font-semibold">{row.name}</TableCell>
                          <TableCell className="p-3 font-mono" dir="ltr">{fmt(row.perServing, isFa, 2)} {row.unit}</TableCell>
                          <TableCell className="p-3 font-mono font-bold" dir="ltr">{fmt(row.targetAmount, isFa, 2)} {row.unit}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : <EmptyResult isFa={isFa} textFa="نام و مقدار دست‌کم یک ماده را وارد کنید." textEn="Enter a name and amount for at least one ingredient." />}
              </Card>
            )}

            {isTimer && (
              <div className="space-y-4">
                <Card className="tool-card gap-4 border-2 border-border bg-cream p-4 shadow-shadow sm:p-6">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? "زمان باقی‌مانده" : "TIME REMAINING"}</p>
                  <p className="text-center font-mono text-6xl font-bold tabular-nums sm:text-8xl" dir="ltr" aria-live="polite">{fmtClock(Math.max(0, timerDuration - elapsed), isFa)}</p>
                  <Progress value={timerDuration > 0 ? (elapsed / timerDuration) * 100 : 0} />
                  <Surface variant="flat" className="min-h-32 border-2 border-border bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))] p-4 text-center">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? `مرحلهٔ ${fmt(timerStage + 1, isFa, 0)} از ${fmt(timerPreset.stages.length, isFa, 0)}` : `STEP ${timerStage + 1} OF ${timerPreset.stages.length}`}</p>
                    <h2 className="mt-2 font-display text-xl font-bold">{isFa ? currentStage.nameFa : currentStage.nameEn}</h2>
                    <p className="mt-2 leading-7 text-ink-soft">{isFa ? currentStage.instructionFa : currentStage.instructionEn}</p>
                    <p className="mt-1 font-mono text-sm font-bold" dir="ltr">{fmtClock(Math.max(0, stageRemaining), isFa)}</p>
                  </Surface>
                  <div className="grid grid-cols-2 gap-3">
                    <Button type="button" variant="mustard" className="min-h-12 justify-center gap-2 duration-100" onClick={() => {
                      if (elapsed >= timerDuration) resetTimer();
                      setRunning((current) => !current);
                    }}>
                      {running ? <><Pause size={17} /> {isFa ? "مکث" : "Pause"}</> : <><Play size={17} /> {elapsed >= timerDuration ? isFa ? "شروع دوباره" : "Brew again" : isFa ? elapsed === 0 ? "شروع دم‌آوری" : "ادامه" : elapsed === 0 ? "Start brew" : "Resume"}</>}
                    </Button>
                    <Button type="button" variant="neutral" className="min-h-12 justify-center gap-2 duration-100" onClick={resetTimer}><RotateCcw size={17} /> {isFa ? "شروع از نو" : "Reset"}</Button>
                  </div>
                  {elapsed >= timerDuration && (
                    <Alert variant="success" className="shadow-hard-xs">
                      <AlertDescription className="w-full text-center font-bold">
                        {isFa ? "دم‌آوری تمام شد؛ نوش جان!" : "Brew complete. Enjoy!"}
                      </AlertDescription>
                    </Alert>
                  )}
                </Card>
                <ol className="space-y-2">
                  {timerPreset.stages.map((stage, index) => (
                    <li key={`${timerPreset.key}-${index}`} className={cn("flex items-start gap-3 rounded-base border-2 border-border p-3 shadow-hard-xs transition-colors duration-100", elapsed >= timerPreset.stages.slice(0, index + 1).reduce((total, item) => total + item.durationSeconds, 0) ? "bg-surface text-ink-soft" : index === timerStage ? "bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))]" : "bg-cream")}>
                      <Badge variant="neutral" size="xs" className="size-7 shrink-0 font-mono text-xs font-bold">{fmt(index + 1, isFa, 0)}</Badge>
                      <span className="min-w-0 flex-1"><b className="block">{isFa ? stage.nameFa : stage.nameEn}</b><span className="mt-1 block text-sm leading-6">{isFa ? stage.instructionFa : stage.instructionEn}</span></span>
                      <bdi className="font-mono text-xs" dir="ltr">{fmtClock(stage.durationSeconds, isFa)}</bdi>
                    </li>
                  ))}
                </ol>
                <a className="text-sm font-semibold text-brand-deep underline underline-offset-2" href={timerPreset.sourceUrl} target="_blank" rel="noreferrer">{isFa ? "راهنمای سازندهٔ دم‌آور" : "Brewer’s published guide"}</a>
              </div>
            )}

            {isSyrup && (
              <Card className="tool-card gap-4 border-2 border-border bg-cream p-4 shadow-shadow sm:p-5">
                <h2 className="font-display text-xl font-bold">{syrupMode === "syrup" ? isFa ? "فرمول شربت" : "SIMPLE SYRUP FORMULA" : isFa ? "رقیق‌سازی کنسانتره" : "CONCENTRATE DILUTION"}</h2>
                {syrupMode === "syrup" ? syrupResult ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Metric isFa={isFa} label={isFa ? "شکر" : "SUGAR"} value={syrupResult.sugarG} unit={isFa ? "گرم" : "g"} />
                    <Metric isFa={isFa} label={isFa ? "آب" : "WATER"} value={syrupResult.waterG} unit={isFa ? "گرم" : "g"} />
                    <p className="sm:col-span-2 text-sm leading-7 text-ink-soft">{isFa ? `برای ${fmt(syrupResult.totalMassG, isFa, 1)} گرم شربت با ${fmt(syrupResult.targetBrix, isFa, 1)} بریکس، این مقدارها را با وزن مخلوط کنید.` : `By mass, combine these amounts for ${fmt(syrupResult.totalMassG, isFa, 1)} g of ${fmt(syrupResult.targetBrix, isFa, 1)} °Bx syrup.`}</p>
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="وزن نهایی و بریکس معتبر وارد کنید (حداکثر ۷۲)." textEn="Enter a valid final mass and Brix (up to 72)." /> : dilutionResult ? dilutionResult.status === "target-too-strong" ? (
                  <Alert variant="destructive" className="shadow-hard-xs"><AlertDescription className="w-full text-sm font-semibold leading-7">{isFa ? "بریکس هدف از کنسانترهٔ فعلی بالاتر است؛ با افزودن آب نمی‌توان به آن رسید." : "The target Brix is higher than the concentrate; adding water cannot reach it."}</AlertDescription></Alert>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Metric isFa={isFa} label={isFa ? "آبِ افزوده" : "WATER TO ADD"} value={dilutionResult.waterToAddG} unit={isFa ? "گرم" : "g"} />
                    <Metric isFa={isFa} label={isFa ? "وزن نهایی" : "FINAL MASS"} value={dilutionResult.finalMassG} unit={isFa ? "گرم" : "g"} />
                    <p className="sm:col-span-2 text-sm leading-7 text-ink-soft">{isFa ? `به ${fmt(dilutionResult.concentrateMassG, isFa, 1)} گرم کنسانتره با ${fmt(dilutionResult.sourceBrix, isFa, 1)} بریکس، ${fmt(dilutionResult.waterToAddG, isFa, 1)} گرم آب اضافه کنید تا به حدود ${fmt(dilutionResult.targetBrix, isFa, 1)} بریکس برسید.` : `Add ${fmt(dilutionResult.waterToAddG, isFa, 1)} g water to ${fmt(dilutionResult.concentrateMassG, isFa, 1)} g of ${fmt(dilutionResult.sourceBrix, isFa, 1)} °Bx concentrate to reach about ${fmt(dilutionResult.targetBrix, isFa, 1)} °Bx.`}</p>
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="وزن کنسانتره و دو مقدار بریکس را وارد کنید." textEn="Enter concentrate mass and both Brix values." />}
                <p className="border-t-2 border-line pt-3 text-xs leading-6 text-ink-soft">
                  {isFa ? "ساخت شربت بر اساس درصد وزنی ساکاروز است. بریکس در آبمیوه و نوشیدنی چندجزئی معیار تقریبی جامدات محلول است، نه درصد دقیق قند؛ با رفراکتومتر اندازه بگیرید و برای ایمنی یا ماندگاری به این محاسبه تکیه نکنید." : "Syrup mode treats Brix as sucrose mass percent. In juice and mixed drinks, Brix approximates soluble solids rather than exact sugar content; measure with a refractometer and do not use this for safety or shelf-life decisions."}
                </p>
                <div className="flex flex-wrap gap-4 text-sm font-semibold text-brand-deep underline underline-offset-2">
                  <a href="https://www.fao.org/fileadmin/templates/inpho/documents/AE618e.pdf" target="_blank" rel="noreferrer">{isFa ? "مرجع تهیهٔ شربت بر پایهٔ بریکس" : "FAO syrup and Brix reference"}</a>
                  <a href="https://www.brixcalculator.com/brix-dilution-calculator.html" target="_blank" rel="noreferrer">{isFa ? "موازنهٔ جرمی رقیق‌سازی" : "Brix dilution mass-balance reference"}</a>
                </div>
              </Card>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function EmptyResult({ isFa, textFa, textEn }: { isFa: boolean; textFa: string; textEn: string }) {
  return <Surface variant="dashed" className="grid min-h-40 place-items-center p-6 text-center text-sm leading-7 text-ink-soft">{isFa ? textFa : textEn}</Surface>;
}

function Metric({ isFa, label, value, unit }: { isFa: boolean; label: string; value: number; unit: string }) {
  return <Surface variant="flat" className="border-2 border-border bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))] p-4"><p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</p><p className="mt-2 font-mono text-3xl font-bold" dir="ltr">{fmt(value, isFa)} {unit}</p></Surface>;
}
