"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { RetroButton } from "@/components/retro/retro-button";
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

const INPUT = "h-12 w-full min-w-0 border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm focus:bg-cream";
const CONTROL = "pressable-sm min-h-11 border-2 border-ink px-3 py-2 text-sm font-bold";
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
    <label className="block min-w-0">
      <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      {children}
    </label>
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
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <CalculatorCollectionNav def={def} isFa={isFa} />
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{isFa ? def.nameFa : def.nameEn}</h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{isFa ? def.descFa : def.descEn}</p>
        </div>
      </section>

      <section className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] md:py-12">
          <div className="h-fit min-w-0 space-y-5 surface-raised p-4 sm:p-5 md:sticky md:top-24">
            <p className="font-pixel text-[9px] leading-relaxed text-ink">INPUT.SYS</p>

            {isNutrition && (
              <div className="space-y-4">
                <Field label={isFa ? "کالری کل دستور (کیلوکالری)" : "TOTAL RECIPE ENERGY (KCAL)"}>
                  <input className={INPUT} type="number" min="0" max="10000000" step="1" inputMode="decimal" value={totalKcal} onChange={(event) => setTotalKcal(event.target.value)} dir="ltr" />
                </Field>
                <Field label={isFa ? "تعداد سروینگ" : "NUMBER OF SERVINGS"}>
                  <input className={INPUT} type="number" min="1" max="10000" step="1" inputMode="numeric" value={nutritionServings} onChange={(event) => setNutritionServings(event.target.value)} dir="ltr" />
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
                        <input className={INPUT} type="number" min="0" step="0.1" inputMode="decimal" value={value} onChange={(event) => setter(event.target.value)} dir="ltr" />
                      </Field>
                    ))}
                  </div>
                </div>
                <p className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft">
                  {isFa ? "این ابزار مقدار کل واردشده را مساوی بین سروینگ‌ها تقسیم می‌کند؛ کالری را از روی ماکروها حدس نمی‌زند. برای رسپی‌های سایت، اطلاعات تغذیه‌ای همان روایت از دیتابیس مواد محاسبه می‌شود." : "This divides entered batch totals evenly; it does not guess calories from macros. Published recipe nutrition is calculated separately from ingredient data."}
                </p>
              </div>
            )}

            {isIngredients && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={isFa ? "سروینگ فعلی" : "CURRENT SERVINGS"}>
                    <input className={INPUT} type="number" min="1" max="10000" step="1" inputMode="numeric" value={baseServings} onChange={(event) => setBaseServings(event.target.value)} dir="ltr" />
                  </Field>
                  <Field label={isFa ? "سروینگ دلخواه" : "TARGET SERVINGS"}>
                    <input className={INPUT} type="number" min="1" max="10000" step="1" inputMode="numeric" value={targetServings} onChange={(event) => setTargetServings(event.target.value)} dir="ltr" />
                  </Field>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{isFa ? "مواد دستور" : "RECIPE INGREDIENTS"}</p>
                    <button type="button" className={cn(CONTROL, "bg-cream")} onClick={() => setIngredients((rows) => [...rows, { id: `ingredient-${Date.now()}`, name: "", amount: "", unit: "g" }])}>
                      {isFa ? "+ افزودن ماده" : "+ ADD ROW"}
                    </button>
                  </div>
                  {ingredients.map((row) => (
                    <div key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_76px_82px_40px] gap-2 border-2 border-ink bg-surface p-2">
                      <input className={cn(INPUT, "px-2 text-xs")} aria-label={isFa ? "نام ماده" : "Ingredient name"} placeholder={isFa ? "نام ماده" : "Ingredient"} value={row.name} onChange={(event) => setIngredients((rows) => rows.map((item) => item.id === row.id ? { ...item, name: event.target.value } : item))} />
                      <input className={cn(INPUT, "px-2 text-xs")} aria-label={isFa ? "مقدار" : "Amount"} type="number" min="0" step="0.1" inputMode="decimal" placeholder="0" value={row.amount} onChange={(event) => setIngredients((rows) => rows.map((item) => item.id === row.id ? { ...item, amount: event.target.value } : item))} dir="ltr" />
                      <select className={cn(INPUT, "appearance-none px-2 text-xs")} aria-label={isFa ? "واحد ماده" : "Ingredient unit"} value={row.unit} onChange={(event) => setIngredients((rows) => rows.map((item) => item.id === row.id ? { ...item, unit: event.target.value } : item))} dir="ltr">
                        <option value="g">g</option><option value="ml">ml</option><option value="cup">cup</option><option value="pc">pc</option>
                      </select>
                      <button type="button" aria-label={isFa ? "حذف ماده" : "Remove ingredient"} disabled={ingredients.length === 1} onClick={() => setIngredients((rows) => rows.filter((item) => item.id !== row.id))} className="pressable-sm grid size-10 place-items-center border-2 border-ink bg-cream text-ink disabled:opacity-40"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
                <p className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft">
                  {isFa ? "مقدار هر ماده را در واحد خودِ دستور وارد کن؛ ابزار فقط متناسب با تعداد سروینگ مقیاس می‌کند و واحد یا چگالی مواد را تبدیل نمی‌کند." : "Enter each amount in its recipe unit. This scales quantities by servings and does not convert units or ingredient density."}
                </p>
              </div>
            )}

            {isTimer && (
              <div className="space-y-4">
                <Field label={isFa ? "روش دم‌آوری" : "BREW METHOD"}>
                  <select className={cn(INPUT, "appearance-none")} value={timerMethod} onChange={(event) => { setTimerMethod(event.target.value as "v60" | "french-press"); resetTimer(); }}>
                    {BREW_TIMER_PRESETS.map((preset) => <option key={preset.key} value={preset.key}>{isFa ? preset.nameFa : preset.nameEn}</option>)}
                  </select>
                </Field>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="border-2 border-ink bg-surface p-2"><p className="text-[10px] text-ink-soft">{isFa ? "قهوه" : "COFFEE"}</p><bdi className="font-mono font-bold">{fmt(timerPreset.coffeeG, isFa, 0)} g</bdi></div>
                  <div className="border-2 border-ink bg-surface p-2"><p className="text-[10px] text-ink-soft">{isFa ? "آب" : "WATER"}</p><bdi className="font-mono font-bold">{fmt(timerPreset.waterG, isFa, 0)} g</bdi></div>
                  <div className="border-2 border-ink bg-surface p-2"><p className="text-[10px] text-ink-soft">{isFa ? "دما" : "TEMP"}</p><bdi className="font-mono font-bold">{fmt(timerPreset.temperatureC, isFa, 0)}°C</bdi></div>
                </div>
                <p className="text-xs leading-6 text-ink-soft">{isFa ? "مقادیر، نقطهٔ شروع هر روش‌اند؛ نسبت و آسیاب را با قهوه و ذائقه تنظیم کن." : "These are starting points; adjust ratio and grind to your coffee and taste."}</p>
              </div>
            )}

            {isSyrup && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {(["syrup", "dilute"] as const).map((mode) => (
                    <button key={mode} type="button" aria-pressed={syrupMode === mode} onClick={() => setSyrupMode(mode)} className={cn(CONTROL, syrupMode === mode ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-cream text-ink")}>
                      {mode === "syrup" ? isFa ? "ساخت شربت" : "MAKE SYRUP" : isFa ? "رقیق‌سازی" : "DILUTE"}
                    </button>
                  ))}
                </div>
                {syrupMode === "syrup" ? (
                  <>
                    <Field label={isFa ? "وزن نهایی شربت (گرم)" : "FINAL SYRUP MASS (G)"}><input className={INPUT} type="number" min="1" max="1000000" step="1" value={syrupMass} onChange={(event) => setSyrupMass(event.target.value)} dir="ltr" /></Field>
                    <Field label={isFa ? "بریکس هدف (درصد وزنی)" : "TARGET BRIX (MASS %)"}><input className={INPUT} type="number" min="0" max="72" step="0.1" value={syrupBrix} onChange={(event) => setSyrupBrix(event.target.value)} dir="ltr" /></Field>
                  </>
                ) : (
                  <>
                    <Field label={isFa ? "وزن کنسانتره (گرم)" : "CONCENTRATE MASS (G)"}><input className={INPUT} type="number" min="1" max="1000000" step="1" value={concentrateMass} onChange={(event) => setConcentrateMass(event.target.value)} dir="ltr" /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label={isFa ? "بریکس فعلی" : "SOURCE BRIX"}><input className={INPUT} type="number" min="0" max="100" step="0.1" value={sourceBrix} onChange={(event) => setSourceBrix(event.target.value)} dir="ltr" /></Field>
                      <Field label={isFa ? "بریکس هدف" : "TARGET BRIX"}><input className={INPUT} type="number" min="0" max="100" step="0.1" value={targetBrix} onChange={(event) => setTargetBrix(event.target.value)} dir="ltr" /></Field>
                    </div>
                  </>
                )}
                <p className="border-s-4 border-s-[var(--vertical-primary)] bg-surface p-3 text-xs leading-6 text-ink-soft">
                  {isFa ? "بریکس در نوشیدنی واقعی تقریبی است؛ اسید، پالپ، الکل و مواد محلول دیگر روی خوانش اثر می‌گذارند. این محاسبه فقط موازنهٔ جرمی با آب را می‌دهد و ایمنی یا ماندگاری را تعیین نمی‌کند." : "Brix is approximate in real beverages: acids, pulp, alcohol, and other dissolved solids affect readings. This is a water-only mass balance, not a safety or shelf-life calculation."}
                </p>
              </div>
            )}

            <RetroButton type="button" tone="ghost" className="no-print min-h-11 w-full justify-center gap-2" onClick={() => window.print()}>
              {isFa ? "چاپ" : "Print"}
            </RetroButton>
            <a href="/tools" className="no-print inline-flex min-h-9 items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:underline">
              {isFa ? <><ArrowRight size={15} /> همهٔ ابزارها</> : <>ALL TOOLS <ArrowLeft size={15} /></>}
            </a>
          </div>

          <div className="min-w-0">
            {isNutrition && (
              <div className="tool-card space-y-4 border-2 border-ink bg-cream p-4 shadow-hard sm:p-5">
                <h2 className="font-display text-xl font-bold">{isFa ? "ارزش غذایی هر سروینگ" : "PER-SERVING NUTRITION"}</h2>
                {nutrition ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([
                      [isFa ? "انرژی" : "Energy", nutrition.perServing.kcal, isFa ? "کیلوکالری" : "kcal"],
                      [isFa ? "پروتئین" : "Protein", nutrition.perServing.proteinG, isFa ? "گرم" : "g"],
                      [isFa ? "کربوهیدرات" : "Carbohydrate", nutrition.perServing.carbsG, isFa ? "گرم" : "g"],
                      [isFa ? "چربی" : "Fat", nutrition.perServing.fatG, isFa ? "گرم" : "g"],
                      [isFa ? "فیبر" : "Fiber", nutrition.perServing.fiberG, isFa ? "گرم" : "g"],
                    ] as const).filter(([, value]) => value !== null).map(([label, value, unit]) => (
                      <div key={label} className="border-2 border-ink bg-surface p-4">
                        <p className="text-sm text-ink-soft">{label}</p>
                        <p className="mt-2 font-mono text-3xl font-bold text-ink" dir="ltr">{fmt(value as number, isFa)} {unit}</p>
                      </div>
                    ))}
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="مقدار کالری و تعداد سروینگ را وارد کن." textEn="Enter total calories and the number of servings." />}
              </div>
            )}

            {isIngredients && (
              <div className="tool-card space-y-4 border-2 border-ink bg-cream p-4 shadow-hard sm:p-5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 className="font-display text-xl font-bold">{isFa ? "مقدار مواد" : "SCALED INGREDIENTS"}</h2>
                  {scaledIngredients && <span className="border-2 border-ink bg-[var(--vertical-primary)] px-2 py-1 font-mono text-xs font-bold text-[var(--vertical-text)]" dir="ltr">×{fmt(scaledIngredients.scale, isFa, 2)}</span>}
                </div>
                {scaledIngredients ? (
                  <div className="overflow-x-auto border-2 border-ink">
                    <table className="w-full min-w-[460px] border-collapse text-sm">
                      <thead className="bg-surface text-start"><tr>
                        <th className="border-b-2 border-ink p-3 text-start">{isFa ? "ماده" : "Ingredient"}</th>
                        <th className="border-b-2 border-ink p-3 text-start">{isFa ? "برای یک سروینگ" : "Per serving"}</th>
                        <th className="border-b-2 border-ink p-3 text-start">{isFa ? `برای ${fmt(scaledIngredients.targetServings, isFa, 0)} سروینگ` : `For ${scaledIngredients.targetServings} servings`}</th>
                      </tr></thead>
                      <tbody>{scaledIngredients.rows.map((row) => <tr key={row.id} className="odd:bg-cream even:bg-surface"><th className="border-b border-line p-3 text-start font-semibold">{row.name}</th><td className="border-b border-line p-3 font-mono" dir="ltr">{fmt(row.perServing, isFa, 2)} {row.unit}</td><td className="border-b border-line p-3 font-mono font-bold" dir="ltr">{fmt(row.targetAmount, isFa, 2)} {row.unit}</td></tr>)}</tbody>
                    </table>
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="نام و مقدار دست‌کم یک ماده را وارد کن." textEn="Enter a name and amount for at least one ingredient." />}
              </div>
            )}

            {isTimer && (
              <div className="space-y-4">
                <div className="tool-card border-2 border-ink bg-cream p-4 shadow-hard sm:p-6">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? "زمان باقی‌مانده" : "TIME REMAINING"}</p>
                  <p className="mt-2 text-center font-mono text-6xl font-bold tabular-nums sm:text-8xl" dir="ltr" aria-live="polite">{fmtClock(Math.max(0, timerDuration - elapsed), isFa)}</p>
                  <div className="mt-4 min-h-32 border-2 border-ink bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))] p-4 text-center">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{isFa ? `مرحلهٔ ${fmt(timerStage + 1, isFa, 0)} از ${fmt(timerPreset.stages.length, isFa, 0)}` : `STEP ${timerStage + 1} OF ${timerPreset.stages.length}`}</p>
                    <h2 className="mt-2 font-display text-xl font-bold">{isFa ? currentStage.nameFa : currentStage.nameEn}</h2>
                    <p className="mt-2 leading-7 text-ink-soft">{isFa ? currentStage.instructionFa : currentStage.instructionEn}</p>
                    <p className="mt-1 font-mono text-sm font-bold" dir="ltr">{fmtClock(Math.max(0, stageRemaining), isFa)}</p>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <RetroButton type="button" tone="mustard" className="min-h-12 justify-center gap-2" onClick={() => {
                      if (elapsed >= timerDuration) resetTimer();
                      setRunning((current) => !current);
                    }}>
                      {running ? <><Pause size={17} /> {isFa ? "مکث" : "Pause"}</> : <><Play size={17} /> {elapsed >= timerDuration ? isFa ? "دوباره شروع کن" : "Brew again" : isFa ? elapsed === 0 ? "شروع دم‌آوری" : "ادامه" : elapsed === 0 ? "Start brew" : "Resume"}</>}
                    </RetroButton>
                    <RetroButton type="button" tone="ghost" className="min-h-12 justify-center gap-2" onClick={resetTimer}><RotateCcw size={17} /> {isFa ? "شروع از نو" : "Reset"}</RetroButton>
                  </div>
                  {elapsed >= timerDuration && <p role="status" className="mt-4 border-2 border-ink bg-[var(--vertical-primary)] p-3 text-center font-bold text-[var(--vertical-text)]">{isFa ? "دم‌آوری تمام شد؛ نوش جان!" : "Brew complete. Enjoy!"}</p>}
                </div>
                <ol className="space-y-2">
                  {timerPreset.stages.map((stage, index) => (
                    <li key={`${timerPreset.key}-${index}`} className={cn("flex items-start gap-3 border-2 border-ink p-3", elapsed >= timerPreset.stages.slice(0, index + 1).reduce((total, item) => total + item.durationSeconds, 0) ? "bg-surface text-ink-soft" : index === timerStage ? "bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))]" : "bg-cream")}>
                      <span className="grid size-7 shrink-0 place-items-center border-2 border-ink bg-surface font-mono text-xs font-bold">{fmt(index + 1, isFa, 0)}</span>
                      <span className="min-w-0 flex-1"><b className="block">{isFa ? stage.nameFa : stage.nameEn}</b><span className="mt-1 block text-sm leading-6">{isFa ? stage.instructionFa : stage.instructionEn}</span></span>
                      <bdi className="font-mono text-xs" dir="ltr">{fmtClock(stage.durationSeconds, isFa)}</bdi>
                    </li>
                  ))}
                </ol>
                <a className="text-sm font-semibold text-brand-deep underline underline-offset-2" href={timerPreset.sourceUrl} target="_blank" rel="noreferrer">{isFa ? "راهنمای سازندهٔ دم‌آور" : "Brewer’s published guide"}</a>
              </div>
            )}

            {isSyrup && (
              <div className="tool-card space-y-4 border-2 border-ink bg-cream p-4 shadow-hard sm:p-5">
                <h2 className="font-display text-xl font-bold">{syrupMode === "syrup" ? isFa ? "فرمول شربت" : "SIMPLE SYRUP FORMULA" : isFa ? "رقیق‌سازی کنسانتره" : "CONCENTRATE DILUTION"}</h2>
                {syrupMode === "syrup" ? syrupResult ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Metric isFa={isFa} label={isFa ? "شکر" : "SUGAR"} value={syrupResult.sugarG} unit={isFa ? "گرم" : "g"} />
                    <Metric isFa={isFa} label={isFa ? "آب" : "WATER"} value={syrupResult.waterG} unit={isFa ? "گرم" : "g"} />
                    <p className="sm:col-span-2 text-sm leading-7 text-ink-soft">{isFa ? `برای ${fmt(syrupResult.totalMassG, isFa, 1)} گرم شربت با ${fmt(syrupResult.targetBrix, isFa, 1)} بریکس، این مقدارها را با وزن مخلوط کن.` : `By mass, combine these amounts for ${fmt(syrupResult.totalMassG, isFa, 1)} g of ${fmt(syrupResult.targetBrix, isFa, 1)} °Bx syrup.`}</p>
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="وزن نهایی و بریکس معتبر وارد کن (حداکثر ۷۲)." textEn="Enter a valid final mass and Brix (up to 72)." /> : dilutionResult ? dilutionResult.status === "target-too-strong" ? (
                  <div role="status" className="border-2 border-ink bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))] p-4 text-sm font-semibold leading-7">{isFa ? "بریکس هدف از کنسانترهٔ فعلی بالاتر است؛ با افزودن آب نمی‌توان به آن رسید." : "The target Brix is higher than the concentrate; adding water cannot reach it."}</div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Metric isFa={isFa} label={isFa ? "آبِ افزوده" : "WATER TO ADD"} value={dilutionResult.waterToAddG} unit={isFa ? "گرم" : "g"} />
                    <Metric isFa={isFa} label={isFa ? "وزن نهایی" : "FINAL MASS"} value={dilutionResult.finalMassG} unit={isFa ? "گرم" : "g"} />
                    <p className="sm:col-span-2 text-sm leading-7 text-ink-soft">{isFa ? `به ${fmt(dilutionResult.concentrateMassG, isFa, 1)} گرم کنسانتره با ${fmt(dilutionResult.sourceBrix, isFa, 1)} بریکس، ${fmt(dilutionResult.waterToAddG, isFa, 1)} گرم آب اضافه کن تا به حدود ${fmt(dilutionResult.targetBrix, isFa, 1)} بریکس برسی.` : `Add ${fmt(dilutionResult.waterToAddG, isFa, 1)} g water to ${fmt(dilutionResult.concentrateMassG, isFa, 1)} g of ${fmt(dilutionResult.sourceBrix, isFa, 1)} °Bx concentrate to reach about ${fmt(dilutionResult.targetBrix, isFa, 1)} °Bx.`}</p>
                  </div>
                ) : <EmptyResult isFa={isFa} textFa="وزن کنسانتره و دو مقدار بریکس را وارد کن." textEn="Enter concentrate mass and both Brix values." />}
                <p className="border-t-2 border-line pt-3 text-xs leading-6 text-ink-soft">
                  {isFa ? "ساخت شربت بر اساس درصد وزنی ساکاروز است. بریکس در آبمیوه و نوشیدنی چندجزئی معیار تقریبی جامدات محلول است، نه درصد دقیق قند؛ با رفراکتومتر اندازه بگیر و برای ایمنی یا ماندگاری به این محاسبه تکیه نکن." : "Syrup mode treats Brix as sucrose mass percent. In juice and mixed drinks, Brix approximates soluble solids rather than exact sugar content; measure with a refractometer and do not use this for safety or shelf-life decisions."}
                </p>
                <div className="flex flex-wrap gap-4 text-sm font-semibold text-brand-deep underline underline-offset-2">
                  <a href="https://www.fao.org/fileadmin/templates/inpho/documents/AE618e.pdf" target="_blank" rel="noreferrer">{isFa ? "مرجع تهیهٔ شربت بر پایهٔ بریکس" : "FAO syrup and Brix reference"}</a>
                  <a href="https://www.brixcalculator.com/brix-dilution-calculator.html" target="_blank" rel="noreferrer">{isFa ? "موازنهٔ جرمی رقیق‌سازی" : "Brix dilution mass-balance reference"}</a>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function EmptyResult({ isFa, textFa, textEn }: { isFa: boolean; textFa: string; textEn: string }) {
  return <div className="grid min-h-40 place-items-center border-2 border-dashed border-line bg-surface p-6 text-center text-sm leading-7 text-ink-soft">{isFa ? textFa : textEn}</div>;
}

function Metric({ isFa, label, value, unit }: { isFa: boolean; label: string; value: number; unit: string }) {
  return <div className="border-2 border-ink bg-[color-mix(in_srgb,var(--vertical-primary)_20%,var(--color-surface))] p-4"><p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">{label}</p><p className="mt-2 font-mono text-3xl font-bold" dir="ltr">{fmt(value, isFa)} {unit}</p></div>;
}
