"use client";

/**
 * /tools/bread-scaler — A.1 bread scaler (pure client math via
 * src/lib/tools/bread-scaler-math, NO DB writes). The server page ships the
 * scalable bakery recipes (first variation, baker's-mode, flour row present,
 * ingredient names already bilingual); this component only does math + UI:
 * recipe select, count, weight per loaf with g/oz, live ingredient cards,
 * hydration badge, full-recipe button, print stylesheet.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Printer } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { calcScaled, formatWeightIn, gramsToOz, ozToGrams, type ScalerRow } from "@/lib/tools/bread-scaler-math";
import { RetroButton } from "@/components/retro/retro-button";
import { ToolPrintStyle } from "@/components/retro/tool-print-style";
import { cn } from "@/lib/utils";

export interface ScalerRecipePayload {
  slug: string;
  titleFa: string;
  titleEn: string;
  variationNameFa: string;
  variationNameEn: string;
  rows: ScalerRow[];
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const INPUT_CLS =
  "h-12 w-full border-2 border-ink bg-surface px-3 font-mono text-sm font-bold text-ink shadow-hard-sm outline-ring/50 focus:bg-cream";

export function BreadScalerTool({ recipes }: { recipes: ScalerRecipePayload[] }) {
  const { isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;

  const [slug, setSlug] = useState("");
  const [countDraft, setCountDraft] = useState("2");
  const [weightDraft, setWeightDraft] = useState("500"); // in `unit`
  const [unit, setUnit] = useState<"g" | "oz">("g");
  const [committed, setCommitted] = useState({ count: 2, weightG: 500 });

  const recipe = useMemo(() => recipes.find((r) => r.slug === slug), [recipes, slug]);
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  /* live recompute — 200 ms debounce on the number inputs */
  useEffect(() => {
    const id = setTimeout(() => {
      const count = clamp(Math.round(Number(countDraft) || 1), 1, 50);
      const raw = Number(weightDraft.replace(",", ".")) || 0;
      const weightG = clamp(unit === "g" ? raw : ozToGrams(raw), 100, 2000);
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

  const result = recipe ? calcScaled(recipe, committed.weightG, committed.count) : null;

  return (
    <div className="tool-page flex flex-1 flex-col">
      <ToolPrintStyle />

      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {"// SCALE.SYS"}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {isFa ? "اسکیلر نان" : "Bread Scaler"}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">
            {isFa
              ? "یک دستور نان را انتخاب کنید، تعداد و وزن هر قرص را بدهید؛ همه‌ی مواد با درصد نان‌وا بازمحاسبه می‌شوند."
              : "Pick a bread recipe, set the loaf count and weight — every ingredient recomputes from the baker's percentages."}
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
                {isFa ? "دستور نان" : "Bread recipe"}
              </span>
              <select
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5 appearance-none")}
              >
                <option value="">{isFa ? "— انتخاب کنید —" : "— SELECT —"}</option>
                {recipes.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {isFa ? r.titleFa : r.titleEn}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa ? "تعداد قرص (۱–۵۰)" : "Loaf count (1–50)"}
              </span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                max={50}
                value={countDraft}
                onChange={(e) => setCountDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

            <label className="block">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                {isFa
                  ? `وزن هر قرص — ${unit === "g" ? "۱۰۰ تا ۲۰۰۰ گرم" : "oz"}`
                  : `Weight per loaf — ${unit === "g" ? "100–2000 g" : "oz"}`}
              </span>
              <input
                type="number"
                inputMode="decimal"
                dir="ltr"
                min={unit === "g" ? 100 : 3.5}
                max={unit === "g" ? 2000 : 70.5}
                step="any"
                value={weightDraft}
                onChange={(e) => setWeightDraft(e.target.value)}
                className={cn(INPUT_CLS, "mt-1.5")}
              />
            </label>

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
          <div className="min-w-0">
            {!recipe || !result ? (
              /* empty state — before a recipe is selected (or unscalable) */
              <div className="flex min-h-[280px] flex-col items-center justify-center border-2 border-dashed border-line bg-cream p-8 text-center">
                <p className="font-pixel text-[10px] leading-relaxed text-ink-soft">
                  {recipes.length === 0 ? "NO.SCALABLE.RECIPES" : "PICK.A.RECIPE"}
                </p>
                <p className="mt-2 font-mono text-xs uppercase tracking-widest text-ink-soft">
                  {recipes.length === 0
                    ? isFa
                      ? "هنوز دستور نانی با فرمول درصد نان‌وا نیست"
                      : "No bread recipe with a baker's-mode formula yet"
                    : isFa
                      ? "یک دستور نان انتخاب کنید"
                      : "Select a bread recipe to scale"}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* total + hydration */}
                <div className="tool-card border-2 border-ink bg-cream p-5 shadow-hard">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "وزن کل خمیر" : "TOTAL DOUGH WEIGHT"}
                  </p>
                  <p dir="ltr" className="mt-1 font-mono text-4xl font-bold text-ink sm:text-5xl">
                    {formatWeightIn(result.totalG, unit)}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span
                      dir="ltr"
                      className="inline-block border-2 border-ink bg-mustard px-2 py-0.5 font-mono text-xs font-bold text-ink shadow-hard-sm"
                    >
                      {isFa ? "هیدراتاسیون" : "HYDRATION"} {result.hydration}%
                    </span>
                    <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                      {committed.count} × {formatWeightIn(committed.weightG, unit)} ·{" "}
                      {isFa ? recipe.titleFa : recipe.titleEn}
                    </span>
                  </div>
                </div>

                {/* ingredient cards */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {result.rows
                    .filter((r) => r.grams > 0.0001)
                    .map((row) => (
                      <div
                        key={`${row.nameEn}-${row.pct}`}
                        className="tool-card border-2 border-ink bg-surface p-4 shadow-hard-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-display text-base font-bold">
                            {isFa ? row.nameFa : row.nameEn}
                          </p>
                          <span dir="ltr" className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                            {row.pct}%
                          </span>
                        </div>
                        <p dir="ltr" className="mt-2 font-mono text-2xl font-bold text-ink">
                          {formatWeightIn(row.grams, unit)}
                        </p>
                        {row.isFlour && (
                          <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-brand-deep">
                            {isFa ? "آرد پایه" : "BASE FLOUR"}
                          </p>
                        )}
                      </div>
                    ))}
                </div>

                {/* full recipe */}
                <div className="tool-card border-2 border-ink bg-cream p-4 shadow-hard">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {isFa ? "دستور کامل" : "FULL RECIPE"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <RetroButton asChild tone="mustard" className="font-mono text-xs">
                      <Link href={`/recipes/${recipe.slug}`}>
                        {isFa ? "دستور کامل" : "Open Full Recipe"}
                        <Arrow className="h-4 w-4" aria-hidden />
                      </Link>
                    </RetroButton>
                    <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                      /recipes/{recipe.slug}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
