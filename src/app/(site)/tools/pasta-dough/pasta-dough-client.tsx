"use client";

/**
 * /tools/pasta-dough — T3 pasta dough calculator (ported from the proven
 * WP shortcode; pure client math via src/lib/tools/dough-math, NO DB).
 * Live recompute (200 ms debounce on number inputs), g/oz unit toggle
 * (converts the flour input value and all outputs), ratio/% read-out
 * switch, preset formula panel (ratios as %), print stylesheet. All
 * labels bilingual through the existing language toggle.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { PASTA_DOUGHS, ingredientLabel } from "@/lib/tools/dough-presets";
import {
  calcPasta,
  formatWeightIn,
  gramsToOz,
  ozToGrams,
} from "@/lib/tools/dough-math";
import { CalcResultGrid } from "@/components/retro/calc-result-grid";
import { RecipeJump } from "@/components/retro/recipe-jump";
import { ScaleMultiplier } from "@/components/retro/scale-multiplier";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { cn } from "@/lib/utils";

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

const INPUT_CLS =
  "h-12 w-full border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm outline-ring/50 focus:bg-cream";

export function PastaDoughTool() {
  const { isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;

  const [doughKey, setDoughKey] = useState("");
  const [servingsDraft, setServingsDraft] = useState("4");
  const [flourDraft, setFlourDraft] = useState("100"); // in `unit`
  const [unit, setUnit] = useState<"g" | "oz">("g");
  const [showRatio, setShowRatio] = useState(false);
  const [factor, setFactor] = useState(1); // UX1 — shared ScaleMultiplier
  const [committed, setCommitted] = useState({ servings: 4, flourG: 100 });

  const preset = PASTA_DOUGHS.find((p) => p.key === doughKey);

  /* live recompute — 200 ms debounce on the number inputs */
  useEffect(() => {
    const id = setTimeout(() => {
      const servings = clamp(Math.round(Number(servingsDraft) || 1), 1, 100);
      const raw = Number(flourDraft.replace(",", ".")) || 0;
      const flourG = clamp(unit === "g" ? raw : ozToGrams(raw), 50, 200);
      setCommitted({ servings, flourG });
    }, 200);
    return () => clearTimeout(id);
  }, [servingsDraft, flourDraft, unit]);

  /* g/oz toggle — converts the flour input VALUE (outputs follow `unit`) */
  function toggleUnit() {
    const next = unit === "g" ? "oz" : "g";
    const raw = Number(flourDraft.replace(",", "."));
    if (raw > 0) {
      setFlourDraft(
        next === "oz" ? gramsToOz(raw).toFixed(1) : ozToGrams(raw).toFixed(0),
      );
    }
    setUnit(next);
  }

  const result = preset
    ? calcPasta(preset, committed.servings, committed.flourG, factor)
    : null;
  const visibleRows = result ? result.rows.filter((r) => r.grams > 0.0001) : [];

  return (
    <div className="tool-page flex flex-1 flex-col">
      <ToolPrintStyle />

      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {"// PASTA.CALC"}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {isFa ? "محاسبه‌گر خمیر پاستا" : "Pasta Dough Calculator"}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">
            {isFa
              ? "نسبت ۱۱ خمیر پاستا را به گرم تبدیل کنید؛ تعداد نفرها و آرد هر نفر را بدهید، بقیه‌اش با ماشین‌حساب."
              : "Turn the ratios of 11 pasta doughs into grams — set servings and flour per serving, and the machine does the rest."}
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
                {isFa ? "نوع خمیر" : "Dough type"}
              </span>
              <select
                value={doughKey}
                onChange={(e) => setDoughKey(e.target.value)}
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

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa ? "تعداد نفر (۱–۱۰۰)" : "Servings (1–100)"}
              </span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                max={100}
                value={servingsDraft}
                onChange={(e) => setServingsDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa
                  ? `آرد هر نفر — ${unit === "g" ? "۵۰ تا ۲۰۰ گرم" : "oz"}`
                  : `Flour per serving — ${unit === "g" ? "50–200 g" : "oz"}`}
              </span>
              <input
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={unit === "g" ? 50 : 1.8}
                max={unit === "g" ? 200 : 7.1}
                step="any"
                value={flourDraft}
                onChange={(e) => setFlourDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            {/* unit + ratio toggles — hidden in print */}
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
                onClick={() => setShowRatio((v) => !v)}
                aria-pressed={showRatio}
                className={cn(
                  "min-h-[38px] border-2 border-ink px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm",
                  showRatio ? "bg-mustard text-ink" : "bg-cream text-ink",
                )}
              >
                {isFa ? "نسبت" : "RATIO"}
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

            {/* formula panel — the preset's ratios as % of flour */}
            {preset && (
              <div className="border-2 border-dashed border-line bg-cream p-3">
                <p className="font-pixel text-[9px] leading-relaxed text-ink">FORMULA.SYS</p>
                <ul className="mt-2 space-y-1">
                  {([
                    ["flour", 1],
                    ...Object.entries(preset.ratios),
                  ] as Array<[string, number]>).map(([key, ratio]) => (
                    <li
                      key={key}
                      className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider"
                    >
                      <span className="text-ink-soft">
                        {isFa ? ingredientLabel(key).fa : ingredientLabel(key).en}
                      </span>
                      <span dir="ltr" className="font-bold text-ink">
                        {(ratio * 100).toFixed(ratio * 100 % 1 === 0 ? 0 : 1)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Link
              href="/tools"
              className="no-print inline-flex min-h-[38px] items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep hover:underline"
            >
              <span aria-hidden>←</span> {isFa ? (ui.back_tools_fa ?? "همه‌ی ابزارها") : (ui.back_tools_en ?? "ALL TOOLS")}
            </Link>
          </div>

          {/* results */}
          <div className="min-w-0">
            {!result ? (
              /* empty state — before a dough type is selected */
              <div className="flex min-h-[280px] flex-col items-center justify-center border-2 border-dashed border-line bg-cream p-8 text-center">
                <p className="font-pixel text-[10px] leading-relaxed text-ink-soft">PICK.A.DOUGH</p>
                <p className="mt-2 font-mono text-xs uppercase tracking-widest text-ink-soft">
                  {isFa ? "یک نوع خمیر انتخاب کنید" : "Select a dough type to compute"}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* 1) total weight — the big mono read-out */}
                <div className="tool-card border-2 border-ink bg-cream p-5 shadow-hard">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "وزن کل خمیر" : "TOTAL DOUGH WEIGHT"}
                  </p>
                  <p dir="ltr" className="mt-1 font-mono text-4xl font-bold text-ink sm:text-5xl">
                    {formatWeightIn(result.totalG, unit)}
                  </p>
                  <p dir="ltr" className="mt-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                    {committed.servings} × {formatWeightIn(committed.flourG, unit)}
                    {factor !== 1 ? ` · ×${factor}` : ""} ·{" "}
                    {isFa ? preset!.name.fa : preset!.name.en}
                  </p>
                </div>

                {/* 2) shared scale multiplier (UX1) */}
                <ScaleMultiplier value={factor} onChange={setFactor} className="tool-card" />

                {/* 3) shared recipe jump — presets carry no slug yet, hidden until one does */}
                {preset!.recipeSlug && (
                  <RecipeJump
                    slug={preset!.recipeSlug}
                    titleFa={preset!.name.fa}
                    titleEn={preset!.name.en}
                    note="دستور کامل / FULL RECIPE"
                  />
                )}

                {/* 4) shared result grid — ratio rides the sub line */}
                <CalcResultGrid
                  rows={visibleRows.map((row) => ({
                    key: row.key,
                    nameFa: ingredientLabel(row.key).fa,
                    nameEn: ingredientLabel(row.key).en,
                    amount: formatWeightIn(row.grams, unit),
                    sub: showRatio ? `${((row.ratio ?? 1) * 100).toFixed(0)}%` : undefined,
                    highlight: row.key === "flour",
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
