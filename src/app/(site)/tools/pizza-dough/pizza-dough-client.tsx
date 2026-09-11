"use client";

/**
 * /tools/pizza-dough — T3 pizza dough calculator, S1-wired: the dough list
 * arrives RESOLVED from the server (src/lib/tools/dough-source — live DB
 * formulas for mapped keys, static presets otherwise). Pure client math via
 * src/lib/tools/dough-math (calcPizza takes generic percentage records, so
 * DB rows beyond the 7 classic keys compute correctly). Live recompute
 * (200 ms debounce), g/oz toggle, baker's % read-out, FORMULA panel, the
 * retro "FROM RECIPE" badge for DB-sourced doughs, print stylesheet.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Printer } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { ingredientLabel } from "@/lib/tools/dough-presets";
import type { ResolvedPizzaDough } from "@/lib/tools/dough-source";
import {
  calcPizza,
  formatWeightIn,
  gramsToOz,
  ozToGrams,
} from "@/lib/tools/dough-math";
import { RetroButton } from "@/components/retro/retro-button";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { cn } from "@/lib/utils";

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

const INPUT_CLS =
  "h-12 w-full border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm outline-ring/50 focus:bg-cream";

export function PizzaDoughTool({ doughs }: { doughs: ResolvedPizzaDough[] }) {
  const { isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;

  const [doughKey, setDoughKey] = useState("");
  const [countDraft, setCountDraft] = useState("1");
  const [weightDraft, setWeightDraft] = useState("250"); // in `unit`
  const [unit, setUnit] = useState<"g" | "oz">("g");
  const [showPct, setShowPct] = useState(false);
  const [committed, setCommitted] = useState({ count: 1, weightG: 250 });

  const dough = doughs.find((d) => d.key === doughKey);
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* live recompute — 200 ms debounce on the number inputs */
  useEffect(() => {
    const id = setTimeout(() => {
      const count = clamp(Math.round(Number(countDraft) || 1), 1, 100);
      const raw = Number(weightDraft.replace(",", ".")) || 0;
      const weightG = clamp(unit === "g" ? raw : ozToGrams(raw), 50, 1000);
      setCommitted({ count, weightG });
    }, 200);
    return () => clearTimeout(id);
  }, [countDraft, weightDraft, unit]);

  /* g/oz toggle — converts the weight input VALUE (outputs follow `unit`) */
  function toggleUnit() {
    const next = unit === "g" ? "oz" : "g";
    const raw = Number(weightDraft.replace(",", "."));
    if (raw > 0) {
      setWeightDraft(
        next === "oz" ? gramsToOz(raw).toFixed(1) : ozToGrams(raw).toFixed(0),
      );
    }
    setUnit(next);
  }

  const result = dough ? calcPizza(dough, committed.count, committed.weightG) : null;
  const visibleRows = result ? result.rows.filter((r) => r.grams > 0.0001) : [];

  return (
    <div className="tool-page flex flex-1 flex-col">
      <ToolPrintStyle />

      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {"// PIZZA.CALC"}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {isFa ? "محاسبه‌گر خمیر پیتزا" : "Pizza Dough Calculator"}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">
            {isFa
              ? "درصد نان‌وای ۱۱ فرمول آماده را به گرم تبدیل کنید؛ تعداد و وزن هر پیتزا را بدهید، بقیه‌اش با ماشین‌حساب."
              : "Turn the baker's % of 11 proven presets into grams — pick a dough, set count and weight per pizza, and the machine does the rest."}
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
                {isFa ? "فرمول خمیر" : "Dough preset"}
              </span>
              <select
                value={doughKey}
                onChange={(e) => setDoughKey(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
              >
                <option value="">{isFa ? "— انتخاب کنید —" : "— SELECT —"}</option>
                {doughs.map((d) => (
                  <option key={d.key} value={d.key}>
                    {isFa ? d.name.fa : d.name.en}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa ? "تعداد پیتزا (۱–۱۰۰)" : "Pizza count (1–100)"}
              </span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                max={100}
                value={countDraft}
                onChange={(e) => setCountDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa
                  ? `وزن هر پیتزا (گرم) — ${unit === "g" ? "۵۰ تا ۱۰۰۰" : "oz"}`
                  : `Weight per pizza — ${unit === "g" ? "50–1000 g" : "oz"}`}
              </span>
              <input
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={unit === "g" ? 50 : 1.8}
                max={unit === "g" ? 1000 : 35.3}
                step="any"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            {/* unit + baker's % toggles — hidden in print */}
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
                onClick={() => setShowPct((v) => !v)}
                aria-pressed={showPct}
                className={cn(
                  "min-h-[38px] border-2 border-ink px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm",
                  showPct ? "bg-mustard text-ink" : "bg-cream text-ink",
                )}
              >
                {isFa ? "درصد نانوا" : "BAKER'S %"}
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

            {/* formula panel — the resolved baker's percentages (DB rows keep
                their formula order and may carry extra ingredients) */}
            {dough && (
              <div className="border-2 border-dashed border-line bg-cream p-3">
                <p className="font-pixel text-[9px] leading-relaxed text-ink">FORMULA.SYS</p>
                <ul className="mt-2 space-y-1">
                  {dough.rows.map((row) => (
                    <li key={row.key} className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider">
                      <span className="text-ink-soft">{isFa ? row.nameFa : row.nameEn}</span>
                      <span dir="ltr" className="font-bold text-ink">{Math.round(row.pct * 10) / 10}%</span>
                    </li>
                  ))}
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
            {!result ? (
              /* empty state — before a dough is selected */
              <div className="flex min-h-[280px] flex-col items-center justify-center border-2 border-dashed border-line bg-cream p-8 text-center">
                <p className="font-pixel text-[10px] leading-relaxed text-ink-soft">PICK.A.DOUGH</p>
                <p className="mt-2 font-mono text-xs uppercase tracking-widest text-ink-soft">
                  {isFa ? "یک فرمول خمیر انتخاب کنید" : "Select a dough preset to compute"}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* total weight — the big mono read-out */}
                <div className="tool-card border-2 border-ink bg-cream p-5 shadow-hard">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "وزن کل خمیر" : "TOTAL DOUGH WEIGHT"}
                    </p>
                    {/* S1 — DB-sourced: the recipe is the single source of truth */}
                    {dough!.source === "db" && dough!.recipeSlug && (
                      <Link
                        href={`/recipes/${dough!.recipeSlug}`}
                        className="inline-flex min-h-[28px] items-center gap-1.5 border-2 border-ink bg-mustard/30 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-ink shadow-hard-sm hover:bg-mustard/60"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden />
                        از دستور رسمی / FROM RECIPE
                      </Link>
                    )}
                  </div>
                  <p dir="ltr" className="mt-1 font-mono text-4xl font-bold text-ink sm:text-5xl">
                    {formatWeightIn(result.totalG, unit)}
                  </p>
                  <p dir="ltr" className="mt-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                    {committed.count} × {formatWeightIn(committed.weightG, unit)} · {isFa ? dough!.name.fa : dough!.name.en}
                  </p>
                </div>

                {/* ingredient cards */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleRows.map((row) => (
                    <div key={row.key} className="tool-card border-2 border-ink bg-surface p-4 shadow-hard-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display text-base font-bold">
                          {isFa ? (row.nameFa ?? ingredientLabel(row.key).fa) : (row.nameEn ?? ingredientLabel(row.key).en)}
                        </p>
                        <span dir="ltr" className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                          {row.key.toUpperCase()}
                        </span>
                      </div>
                      <p dir="ltr" className="mt-2 font-mono text-2xl font-bold text-ink">
                        {showPct ? `${row.pct}%` : formatWeightIn(row.grams, unit)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* related recipe — preset-carried slug only (DB-sourced doughs
                    carry the FROM RECIPE badge above instead) */}
                {dough!.source === "preset" && dough!.recipeSlug && (
                  <div className="tool-card border-2 border-ink bg-cream p-4 shadow-hard">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      {isFa ? "این فرمول را کامل بپزید" : "BAKE THE FULL RECIPE"}
                    </p>
                    <RetroButton asChild tone="mustard" className="mt-3 font-mono text-xs">
                      <Link href={`/recipes/${dough!.recipeSlug}`}>
                        {isFa ? "دستور کامل" : "Full recipe"}
                        <Arrow className="h-4 w-4" aria-hidden />
                      </Link>
                    </RetroButton>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
