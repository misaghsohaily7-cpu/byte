"use client";

/**
 * /tools/coffee-ratio — A.1 coffee ratio calculator (pure client math via
 * src/lib/tools/coffee-math, NO DB writes). Method-driven ratio window, a
 * coffee→water / water→coffee direction toggle, g/oz units, live output,
 * the method's temp/time panel, bilingual "why this ratio?" note, related
 * coffee recipes passed from the server page, print stylesheet.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Printer } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { BREW_METHODS, defaultRatio, ratioLabel } from "@/lib/tools/coffee-presets";
import type { CoffeeInputType } from "@/lib/tools/coffee-math";
import {
  calcCoffee,
  formatWeightIn,
  gramsToOz,
  ozToGrams,
} from "@/lib/tools/coffee-math";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeJump } from "@/components/retro/recipe-jump";
import { ScaleMultiplier } from "@/components/retro/scale-multiplier";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { cn } from "@/lib/utils";

export interface RelatedRecipe {
  slug: string;
  title_fa: string;
  title_en: string;
  description_fa: string;
  description_en: string;
  image: string;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const INPUT_CLS =
  "h-12 w-full border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm outline-ring/50 focus:bg-cream";

export function CoffeeRatioTool({ related }: { related: RelatedRecipe[] }) {
  const { isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;

  const [methodKey, setMethodKey] = useState(BREW_METHODS[0].key);
  const [inputType, setInputType] = useState<CoffeeInputType>("coffee");
  const [amountDraft, setAmountDraft] = useState("18"); // grams or oz per `unit`
  const [unit, setUnit] = useState<"g" | "oz">("g");
  const [ratioRaw, setRatioRaw] = useState(defaultRatio(BREW_METHODS[0]));
  const [committedAmount, setCommittedAmount] = useState(18);
  const [factor, setFactor] = useState(1); // UX1 — shared ScaleMultiplier

  const method = useMemo(
    () => BREW_METHODS.find((m) => m.key === methodKey) ?? BREW_METHODS[0],
    [methodKey],
  );
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const [rMin, rMax] = method.ratioRange;

  /* the effective ratio is DERIVED: switching method re-clamps it into the
     new window without an effect (previous raw value is kept as-is) */
  const ratio = clamp(ratioRaw, rMin, rMax);

  /* live recompute — 200 ms debounce on the amount input */
  useEffect(() => {
    const id = setTimeout(() => {
      const raw = Number(amountDraft.replace(",", ".")) || 0;
      const grams = unit === "g" ? raw : ozToGrams(raw);
      setCommittedAmount(grams > 0 ? grams : 0);
    }, 200);
    return () => clearTimeout(id);
  }, [amountDraft, unit]);

  /* g/oz toggle — converts the amount input VALUE (outputs follow `unit`) */
  function toggleUnit() {
    const next = unit === "g" ? "oz" : "g";
    const raw = Number(amountDraft.replace(",", "."));
    if (raw > 0) {
      setAmountDraft(
        next === "oz" ? gramsToOz(raw).toFixed(1) : ozToGrams(raw).toFixed(0),
      );
    }
    setUnit(next);
  }

  function pickMethod(key: string) {
    const next = BREW_METHODS.find((m) => m.key === key);
    if (!next) return;
    setMethodKey(key);
    setRatioRaw(defaultRatio(next));
  }

  const result = calcCoffee(method, ratio, inputType, committedAmount, factor);

  return (
    <div className="tool-page flex flex-1 flex-col">
      <ToolPrintStyle />

      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {"// COFFEE.SYS"}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {isFa ? "محاسبه‌گر نسبت قهوه" : "Coffee Ratio Calculator"}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">
            {isFa
              ? "روش دم‌آوری را انتخاب کنید، مقدار قهوه یا آب را بدهید و نسبت دقیق را با دما و زمان بگیرید."
              : "Pick a brew method, enter coffee or water, and get the exact ratio with brew temperature and time."}
          </p>
        </div>
      </section>

      {/* ---------------- calculator ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[340px_1fr] md:py-14">
          {/* inputs */}
          <div className="h-fit space-y-5 border-2 border-ink bg-surface p-5 shadow-hard md:sticky md:top-24">
            <p className="font-pixel text-[9px] leading-relaxed text-ink">INPUT.SYS</p>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa ? "روش دم‌آوری" : "Brew method"}
              </span>
              <select
                value={methodKey}
                onChange={(e) => pickMethod(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
              >
                {BREW_METHODS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {isFa ? m.name.fa : m.name.en}
                  </option>
                ))}
              </select>
            </label>

            {/* direction toggle */}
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
                  onClick={() => setInputType(key)}
                  aria-pressed={inputType === key}
                  className={cn(
                    "min-h-[44px] border-2 border-ink px-2 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider shadow-hard-sm",
                    inputType === key ? "bg-ink text-cream" : "bg-cream text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {inputType === "coffee"
                  ? isFa
                    ? `مقدار قهوه (${unit === "g" ? "گرم" : "oz"})`
                    : `Coffee amount (${unit === "g" ? "g" : "oz"})`
                  : isFa
                    ? `مقدار آب (${unit === "g" ? "گرم" : "oz"})`
                    : `Water amount (${unit === "g" ? "g" : "oz"})`}
              </span>
              <input
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={0}
                step="any"
                value={amountDraft}
                onChange={(e) => setAmountDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            {/* ratio — number + slider bound to the method's window */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {isFa ? "نسبت" : "Ratio"}
                </span>
                <span dir="ltr" className="font-mono text-sm font-bold text-ink">
                  {ratioLabel(ratio)}
                </span>
              </div>
              <input
                type="range"
                min={rMin}
                max={rMax}
                step={rMax - rMin <= 1 ? 0.1 : 0.5}
                value={ratio}
                onChange={(e) => setRatioRaw(Number(e.target.value))}
                aria-label={isFa ? "نسبت قهوه به آب" : "Coffee to water ratio"}
                className="mt-2 h-2 w-full appearance-none border-2 border-ink bg-cream accent-brand"
              />
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  dir="ltr"
                  min={rMin}
                  max={rMax}
                  step="any"
                  value={ratio}
                  onChange={(e) =>
                    setRatioRaw(clamp(Number(e.target.value) || rMin, rMin, rMax))
                  }
                  className="h-10 w-24 border-2 border-ink bg-cream px-2 font-mono text-sm font-bold shadow-hard-sm"
                />
                <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                  {rMin}–{rMax}
                </span>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleUnit}
                aria-pressed={unit === "oz"}
                className={cn(
                  "min-h-[38px] border-2 border-ink px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm",
                  unit === "oz" ? "bg-mustard text-ink" : "bg-cream text-ink",
                )}
              >
                {unit === "g" ? "g → oz" : "oz → g"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                aria-label={isFa ? "چاپ" : "Print"}
                className="ms-auto flex h-[38px] w-[38px] items-center justify-center border-2 border-ink bg-cream shadow-hard-sm"
              >
                <Printer className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <Link
              href="/tools"
              className="no-print inline-flex min-h-[38px] items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:underline"
            >
              <span aria-hidden>←</span>{" "}
              {isFa ? (ui.back_tools_fa ?? "همه‌ی ابزارها") : (ui.back_tools_en ?? "ALL TOOLS")}
            </Link>
          </div>

          {/* results */}
          <div className="min-w-0 space-y-5">
            {/* big read-out */}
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
                    {formatWeightIn(result.coffeeG, unit)}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                    {isFa ? "آب" : "WATER"}
                  </p>
                  <p dir="ltr" className="font-mono text-3xl font-bold text-ink sm:text-4xl">
                    {formatWeightIn(result.waterG, unit)}
                  </p>
                </div>
              </div>
              <p dir="ltr" className="mt-3 inline-block border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-xs font-bold text-ink shadow-hard-sm">
                {ratioLabel(result.ratio)}
              </p>
            </div>

            {/* UX1 — shared scale multiplier: ×N scales coffee AND water, ratio holds */}
            <ScaleMultiplier value={factor} onChange={setFactor} className="tool-card" />

            {/* shared recipe jump — methods carry no slug yet, hidden until one does */}
            {method.recipeSlug && (
              <RecipeJump
                slug={method.recipeSlug}
                titleFa={method.recipeTitleFa ?? method.name.fa}
                titleEn={method.recipeTitleEn ?? method.name.en}
                note="دستور کامل / FULL RECIPE"
              />
            )}

            {/* method panel — temp + time */}
            <div className="tool-card border-2 border-ink bg-surface p-5 shadow-hard">
              <p className="font-pixel text-[9px] leading-relaxed text-ink">METHOD.SYS</p>
              <h2 className="mt-1 font-display text-xl font-bold">
                {isFa ? method.name.fa : method.name.en}
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="border-2 border-ink bg-cream p-3">
                  <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                    {isFa ? "دما" : "TEMP"}
                  </p>
                  <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                    {method.temp}°C
                  </p>
                </div>
                <div className="border-2 border-ink bg-cream p-3">
                  <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                    {isFa ? "زمان" : "TIME"}
                  </p>
                  <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                    {method.timeRange}
                  </p>
                </div>
                <div className="border-2 border-ink bg-cream p-3">
                  <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                    {isFa ? "پنجره‌ی نسبت" : "RATIO WINDOW"}
                  </p>
                  <p dir="ltr" className="font-mono text-lg font-bold text-ink">
                    {rMin}–{rMax}
                  </p>
                </div>
              </div>

              {/* why this ratio */}
              <div className="mt-4 border-t-2 border-dashed border-line pt-3">
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                  {isFa ? "چرا این نسبت؟" : "WHY THIS RATIO?"}
                </p>
                <p dir={isFa ? "rtl" : "ltr"} className="mt-1.5 leading-7 text-ink-soft">
                  {isFa ? method.description.fa : method.description.en}
                </p>
              </div>
            </div>

            {/* related coffee recipes (server-provided) */}
            <div className="tool-card border-2 border-ink bg-surface p-5 shadow-hard">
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
              <Link href="/recipes?vertical=coffee">
                {isFa ? "همه‌ی دستورهای قهوه" : "All coffee recipes"}
                <Arrow className="h-4 w-4" aria-hidden />
              </Link>
            </RetroButton>
          </div>
        </div>
      </section>
    </div>
  );
}
