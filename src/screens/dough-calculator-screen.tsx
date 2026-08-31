"use client";

/**
 * /tools/dough — DOUGH.CALC (CHANGE 4, database-driven).
 *
 * Zero hardcoded formulas: everything reads from the repository layer
 * (recipes.json via getVariation) and the pure baker's-% math helpers.
 *
 * URL contract:
 *   /tools/dough            → FORMULA.PICK (vertical chips + all variations)
 *   /tools/dough?v=r/v      → calculator preloaded with that formula
 *
 * Target modes: PIECES × WEIGHT (default, seeded from formula.target)
 * · BY TOTAL · BY FLOUR. Grams recompute live; baker's % rows are
 * editable. Ingredient rows reuse the CHANGE 3 checklist component as
 * a real weighing list — tick each line while it sits on the scale.
 *
 * SAVE → MY_FORMULAS.DAT (localStorage byte:my_formulas; migrates to
 * real accounts when auth lands) · SHARE → copies the ?v= deep link ·
 * RESET → back to the canonical formula · PRINT → receipt-only page.
 * The screen stays a fully-interactive client component; page-level
 * metadata is rendered server-side by src/app/tools/dough/page.tsx
 * (R2 Batch C). Data access remains 100% via the repository layer.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FolderOpen,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";
import {
  UI,
  flourFromTotal,
  formulaFlourG,
  formulaTotalG,
  getIngredient,
  getRecipes,
  getVariation,
  getVerticals,
} from "@/data";
import { getVerticalColor } from "@/lib/vertical-colors";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { FilterChip } from "@/components/retro/filter-chip";
import { RetroButton } from "@/components/retro/retro-button";
import { StepChecklistRow } from "@/components/retro/step-checklist-row";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useStepProgress } from "@/hooks/use-step-progress";
import { useMyFormulas, type CalcMode, type SavedFormula } from "@/hooks/use-my-formulas";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type Mode = CalcMode;
/** display order — pieces×weight first: it is the canonical seed mode */
const MODES: Mode[] = ["pieces", "total", "flour"];

/** tolerant positive-number parse for typing-friendly inputs */
function parseNum(s: string): number {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** grams readout: 1 decimal under 10 g, whole grams above */
function fmtG(g: number): string {
  const v = Number.isFinite(g) ? g : 0;
  return `${v >= 10 ? Math.round(v) : Number(v.toFixed(1))}G`;
}

/** one mono readout row of the side panel */
function MonoRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-dashed border-line py-1.5 last:border-b-0">
      <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">{label}</span>
      <span
        dir="ltr"
        className={cn("font-mono text-xs text-ink", strong ? "text-base font-bold" : "font-bold")}
      >
        {value}
      </span>
    </div>
  );
}

/** square mono number input */
function NumField({
  label,
  value,
  onChange,
  ariaLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  ariaLabel?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-ink-soft">
        {label}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        dir="ltr"
        value={value}
        aria-label={ariaLabel ?? label}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border-2 border-ink bg-surface px-3 py-2 font-mono text-sm font-bold text-ink shadow-hard-sm focus:outline-none focus:ring-2 focus:ring-brand"
      />
    </label>
  );
}

/** one dotted-leader receipt line, staggered in via --i */
function ReceiptLine({
  i,
  left,
  right,
  bold,
}: {
  i: number;
  left: string;
  right: string;
  bold?: boolean;
}) {
  return (
    <div
      className={cn(
        "receipt-line flex items-baseline gap-2 font-mono",
        bold ? "text-sm font-bold" : "text-xs",
      )}
    >
      <span className="max-w-[55%] truncate">{left}</span>
      <span aria-hidden className="flex-1 border-b border-dotted border-ink/50" />
      <span dir="ltr">{right}</span>
    </div>
  );
}

export function DoughCalculatorScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const { toast } = useToast();
  const { list: savedList, save, remove } = useMyFormulas();

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const vParam = searchParams.get("v") ?? "";
  const verticalFilter = searchParams.get("vertical") ?? "";

  /* ---------------- calculator state ---------------- */
  const [mode, setMode] = useState<Mode>("pieces");
  const [pcts, setPcts] = useState<string[]>([]);
  const [flourG, setFlourG] = useState("500");
  const [totalG, setTotalG] = useState("850");
  const [pieces, setPieces] = useState("6");
  const [pieceG, setPieceG] = useState("250");

  /** saved formula waiting to be applied after its ?v= lands in the URL */
  const pendingLoad = useRef<SavedFormula | null>(null);

  const found = useMemo(() => {
    if (!vParam) return undefined;
    const [r, v] = vParam.split("/");
    return r && v ? getVariation(r, v) : undefined;
  }, [vParam]);

  /** apply a saved formula to the controls */
  const applySaved = useCallback((f: SavedFormula) => {
    setMode(f.mode);
    setPcts(f.pcts.map((p) => String(p)));
    if (typeof f.anchor.flourG === "number") setFlourG(String(f.anchor.flourG));
    if (typeof f.anchor.totalG === "number") setTotalG(String(f.anchor.totalG));
    if (typeof f.anchor.pieces === "number") setPieces(String(f.anchor.pieces));
    if (typeof f.anchor.pieceG === "number") setPieceG(String(f.anchor.pieceG));
  }, []);

  /* (re)seed controls from the canonical formula whenever ?v= changes */
  useEffect(() => {
    const pending = pendingLoad.current;
    if (pending && pending.key === vParam) {
      pendingLoad.current = null;
      applySaved(pending);
      return;
    }
    const [r, v] = vParam.split("/");
    const hit = r && v ? getVariation(r, v) : undefined;
    if (!hit) return;
    const f = hit.variation.formula;
    setPcts(f.items.map((i) => String(i.bakers_pct)));
    setPieces(String(f.target.pieces));
    setPieceG(String(f.target.weight_per_piece_g));
    setTotalG(String(Math.round(formulaTotalG(f))));
    setFlourG(String(Math.round(formulaFlourG(f))));
    setMode("pieces");
  }, [vParam, applySaved, searchParams]);
  /* ^ searchParams identity plays the role location.key played under the
     legacy router: every navigation (even same-?v=) re-seeds the panel,
     except when a saved formula is pending in pendingLoad.current */

  /* ---------------- live math ---------------- */
  const calc = useMemo(() => {
    if (!found) return null;
    const items = found.variation.formula.items;
    /* first paint after a deep link: pcts state is still empty —
       fall back to the canonical percentages until the effect seeds it */
    const raw =
      pcts.length === items.length ? pcts : items.map((i) => String(i.bakers_pct));
    const nums = raw.map(parseNum);
    const sumPct = nums.reduce((a, b) => a + b, 0);
    const flourPct = items.reduce((s, i, idx) => s + (i.is_flour ? nums[idx] : 0), 0);
    let fG = 0;
    let tG = 0;
    let pc = 0;
    if (mode === "flour") {
      fG = parseNum(flourG);
      tG = sumPct > 0 ? (fG * sumPct) / 100 : 0;
      pc = found.variation.formula.target.pieces;
    } else if (mode === "total") {
      tG = parseNum(totalG);
      fG = sumPct > 0 ? flourFromTotal(found.variation.formula, tG) : 0;
      pc = found.variation.formula.target.pieces;
    } else {
      pc = Math.max(1, Math.round(parseNum(pieces)));
      tG = pc * parseNum(pieceG);
      fG = sumPct > 0 ? flourFromTotal(found.variation.formula, tG) : 0;
    }
    const grams = nums.map((p) => (fG * p) / 100);
    const hyd =
      flourPct > 0
        ? (items.reduce((s, i, idx) => s + (i.is_water ? nums[idx] : 0), 0) / flourPct) * 100
        : 0;
    const salt =
      flourPct > 0
        ? (items.reduce(
            (s, i, idx) => s + (getIngredient(i.ingredient)?.type === "salt" ? nums[idx] : 0),
            0,
          ) /
            flourPct) *
          100
        : 0;
    const perPiece = pc > 0 ? tG / pc : 0;
    return { nums, grams, sumPct, flourPct, flourG: fG, totalG: tG, pieces: pc, hyd, salt, perPiece };
  }, [found, pcts, mode, flourG, totalG, pieces, pieceG]);

  /* weighing checklist — same persistence pattern as METHOD steps */
  const weighKey = found ? `calc:${found.recipe.slug}/${found.variation.slug}` : "none";
  const itemCount = found ? found.variation.formula.items.length : 0;
  const weigh = useStepProgress(weighKey, itemCount);

  usePageMeta({
    titleFa: found
      ? `ماشین‌حساب خمیر — ${found.recipe.title_fa} / ${found.variation.name_fa}`
      : "ماشین‌حساب خمیر — BYTE LAB",
    titleEn: found
      ? `DOUGH.CALC — ${found.recipe.title_en} / ${found.variation.name_en}`
      : "DOUGH.CALC — BYTE LAB",
    descriptionFa: ui.calc_sub_fa,
    descriptionEn: ui.calc_sub_en,
  });

  /* ---------------- actions ---------------- */
  function loadFormula() {
    if (!found) return;
    const f = found.variation.formula;
    setPcts(f.items.map((i) => String(i.bakers_pct)));
    setPieces(String(f.target.pieces));
    setPieceG(String(f.target.weight_per_piece_g));
    setTotalG(String(Math.round(formulaTotalG(f))));
    setFlourG(String(Math.round(formulaFlourG(f))));
    setMode("pieces");
  }

  function onSave() {
    if (!found || !calc) return;
    save({
      key: `${found.recipe.slug}/${found.variation.slug}`,
      ts: Date.now(),
      label_fa: `${found.recipe.title_fa} — ${found.variation.name_fa}`,
      label_en: `${found.recipe.title_en} — ${found.variation.name_en}`,
      mode,
      pcts: calc.nums,
      anchor:
        mode === "flour"
          ? { flourG: parseNum(flourG) }
          : mode === "total"
            ? { totalG: parseNum(totalG) }
            : { pieces: calc.pieces, pieceG: parseNum(pieceG) },
    });
    toast({ description: isFa ? ui.saved_toast_fa : ui.saved_toast_en });
  }

  function onLoadSaved(f: SavedFormula) {
    if (f.key === vParam) {
      applySaved(f);
      return;
    }
    pendingLoad.current = f;
    router.push(`/tools/dough?v=${f.key}`, { scroll: false });
  }

  function onShare() {
    const okMsg = isFa ? ui.share_copied_fa : ui.share_copied_en;
    const failMsg = isFa ? ui.copy_failed_fa : ui.copy_failed_en;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(window.location.href)
        .then(() => toast({ description: okMsg }))
        .catch(() => toast({ description: failMsg }));
    } else {
      toast({ description: failMsg });
    }
  }

  function setVerticalParam(next: string) {
    const params = new URLSearchParams(searchParams);
    params.delete("v");
    if (!next) params.delete("vertical");
    else params.set("vertical", next);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  /* ---------------- render ---------------- */
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const verticals = getVerticals();

  /* picker / not-found share this section */
  const PickerBlock = (
    <div className="no-print">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
          {t(ui, "mode_label")}:
        </span>
        <FilterChip active={verticalFilter === ""} onClick={() => setVerticalParam("")}>
          {t(recipesUi, "filter_all")}
        </FilterChip>
        {verticals.map((v) => {
          const c = getVerticalColor(v.color);
          return (
            <FilterChip
              key={v.id}
              active={verticalFilter === v.id}
              activeClass={verticalFilter === v.id ? `${c.bg} ${c.text}` : undefined}
              onClick={() => setVerticalParam(v.id)}
            >
              {isFa ? v.name_fa : v.name_en}
            </FilterChip>
          );
        })}
      </div>

      <div className="mt-8 space-y-8">
        {getRecipes(verticalFilter || undefined).map((family) => (
          <section key={family.slug}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-2">
              <h2 className="font-display text-xl font-bold">{isFa ? family.title_fa : family.title_en}</h2>
              <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {family.slug.toUpperCase()} · {String(family.variations.length).padStart(2, "0")} VAR
              </span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {family.variations.map((v) => {
                const hyd = v.formula.items
                  .filter((i) => i.is_water)
                  .reduce((s, i) => s + i.bakers_pct, 0);
                return (
                  <Link
                    key={v.slug}
                    href={`/tools/dough?v=${family.slug}/${v.slug}`}
                    className="group flex items-center justify-between gap-3 border-2 border-ink bg-surface p-4 shadow-hard hover-lift"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-bold group-hover:text-brand-deep">
                        {isFa ? v.name_fa : v.name_en}
                      </p>
                      <p dir="ltr" className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                        HYD {hyd.toFixed(0)}% · {v.formula.target.pieces}×
                        {v.formula.target.weight_per_piece_g}G
                      </p>
                    </div>
                    <Arrow
                      className="h-4 w-4 shrink-0 text-ink-soft transition-colors group-hover:text-brand-deep"
                      aria-hidden
                    />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
        {getRecipes(verticalFilter || undefined).length === 0 && (
          <p className="border-2 border-dashed border-line p-8 text-center font-mono text-xs uppercase tracking-widest text-ink-soft">
            {t(ui, "pick_empty")}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs
        items={[
          { label: t(ui, "title"), to: "/tools" },
          { label: "DOUGH.CALC" },
        ]}
      />

      {/* ---------------- page header ---------------- */}
      <section className="no-print border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {ui.calc_kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t(ui, "calc_title")}</h1>
          <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">{t(ui, "calc_sub")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <RetroButton asChild tone="secondary" className="font-mono text-[11px]">
              <Link href="/tools">
                <Arrow className="h-3.5 w-3.5" aria-hidden />
                {t(ui, "back_tools")}
              </Link>
            </RetroButton>
            {found && (
              <RetroButton
                asChild
                tone="secondary"
                className="font-mono text-[11px]"
              >
                <Link href={`/recipes/${found.recipe.slug}/${found.variation.slug}`}>
                  {isFa ? found.recipe.title_fa : found.recipe.title_en}
                </Link>
              </RetroButton>
            )}
          </div>
        </div>
      </section>

      {/* ---------------- body ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          {!vParam && PickerBlock}

          {vParam && !found && (
            <div className="no-print flex flex-col items-center py-10 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[40ch] font-display text-xl font-bold">
                {isFa ? ui.not_found_fa : ui.not_found_en}
              </p>
              <p className="mt-2 font-pixel text-[9px] tracking-widest text-ink-soft">ERR_NO_FORMULA</p>
              <RetroButton tone="primary" className="mt-8 font-mono text-xs" onClick={() => router.push(pathname, { scroll: false })}>
                {t(ui, "pick_prompt")}
              </RetroButton>
            </div>
          )}

          {found && calc && (
            <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
              {/* ----- left: controls + weighing checklist ----- */}
              <div className="no-print min-w-0 space-y-8">
                {/* target mode tabs */}
                <div className="border-2 border-ink bg-surface p-4 shadow-hard">
                  <p className="font-pixel text-[9px] leading-relaxed text-ink">TARGET.SYS</p>
                  <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t(ui, "mode_label")}>
                    {MODES.map((m) => (
                      <FilterChip
                        key={m}
                        active={mode === m}
                        activeClass={mode === m ? "bg-mustard text-ink" : undefined}
                        onClick={() => setMode(m)}
                      >
                        {t(ui, `mode_${m}`)}
                      </FilterChip>
                    ))}
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {mode === "flour" && (
                      <NumField label={t(ui, "label_flour")} value={flourG} onChange={setFlourG} />
                    )}
                    {mode === "total" && (
                      <NumField label={t(ui, "label_total")} value={totalG} onChange={setTotalG} />
                    )}
                    {mode === "pieces" && (
                      <>
                        <NumField label={t(ui, "label_pieces")} value={pieces} onChange={setPieces} />
                        <NumField
                          label={t(ui, "label_piece_weight")}
                          value={pieceG}
                          onChange={setPieceG}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* ingredient rows = weighing checklist (reuses CHANGE 3 row) */}
                <div className="border-2 border-ink bg-surface p-4 shadow-hard sm:p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-pixel text-[9px] leading-relaxed text-ink">WEIGH.LIST</p>
                    <span dir="ltr" className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                      {String(weigh.done).padStart(2, "0")}/{String(weigh.total).padStart(2, "0")}
                    </span>
                  </div>
                  <ol className="mt-4">
                    {found.variation.formula.items.map((item, idx) => {
                      const ingredient = getIngredient(item.ingredient);
                      return (
                        <StepChecklistRow
                          key={item.ingredient}
                          index={idx}
                          text={
                            ingredient
                              ? isFa
                                ? ingredient.name_fa
                                : ingredient.name_en
                              : item.ingredient
                          }
                          checked={weigh.state[idx] ?? false}
                          onToggle={() => weigh.toggle(idx)}
                          isLast={idx === itemCount - 1}
                          checkLabel={t(ui, "weigh_aria")}
                          endSlot={
                            <span
                              dir="ltr"
                              className="border-2 border-ink bg-cream px-2 py-0.5 font-mono text-xs font-bold text-ink"
                            >
                              {fmtG(calc.grams[idx])}
                            </span>
                          }
                        />
                      );
                    })}
                  </ol>
                  {weigh.done > 0 && (
                    <button
                      type="button"
                      onClick={weigh.reset}
                      className="mt-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft underline decoration-dotted underline-offset-4 hover:text-brand-deep"
                    >
                      <RotateCcw className="me-1 inline h-3 w-3" aria-hidden />
                      RESET
                    </button>
                  )}
                  <p className="mt-3 border-t-2 border-line pt-3 font-mono text-[10px] leading-5 text-ink-soft">
                    ■ {t(ui, "hydration_note")}
                  </p>
                </div>
              </div>

              {/* ----- right: readouts + receipt + actions ----- */}
              <div className="min-w-0 space-y-6">
                {/* live readouts */}
                <aside className="no-print border-2 border-ink bg-surface p-4 shadow-hard">
                  <p className="font-pixel text-[9px] leading-relaxed text-ink">READOUT.SYS</p>
                  <div className="mt-3 space-y-1.5">
                    <MonoRow
                      label={t(ui, "readout_hydration")}
                      value={`${calc.hyd.toFixed(1)}%`}
                      strong
                    />
                    <MonoRow label={t(ui, "readout_salt")} value={`${calc.salt.toFixed(1)}%`} />
                    <MonoRow label={t(ui, "readout_total")} value={`${calc.totalG.toFixed(0)}G`} />
                    <MonoRow label={t(ui, "readout_per_piece")} value={`${calc.perPiece.toFixed(0)}G`} />
                    <MonoRow
                      label="Σ%"
                      value={`${calc.sumPct.toFixed(1)}% / ${calc.flourG.toFixed(0)}G FLOUR`}
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <RetroButton
                      tone="primary"
                      onClick={onSave}
                      className="font-mono text-[11px]"
                      aria-label={t(ui, "save")}
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden />
                      {t(ui, "save")}
                    </RetroButton>
                    <RetroButton
                      tone="secondary"
                      onClick={onShare}
                      className="font-mono text-[11px]"
                      aria-label={t(ui, "share")}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden />
                      {t(ui, "share")}
                    </RetroButton>
                    <RetroButton
                      tone="secondary"
                      onClick={() => window.print()}
                      className="font-mono text-[11px]"
                      aria-label={t(ui, "print")}
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden />
                      {t(ui, "print")}
                    </RetroButton>
                    <RetroButton
                      tone="secondary"
                      onClick={loadFormula}
                      className="font-mono text-[11px]"
                      aria-label={t(ui, "reset")}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                      {t(ui, "reset")}
                    </RetroButton>
                  </div>
                </aside>

                {/* RECEIPT.SYS — the printable artifact */}
                <div key={vParam} className="receipt-edge border-2 border-ink bg-surface p-5 shadow-hard print:shadow-none">
                  <p className="receipt-line text-center font-pixel text-[9px] tracking-widest text-ink">
                    {ui.receipt_kicker}
                  </p>
                  <p className="receipt-line mt-2 text-center font-mono text-xs font-bold uppercase tracking-widest" style={{ "--i": 1 } as React.CSSProperties}>
                    {isFa
                      ? `${found.recipe.title_fa} — ${found.variation.name_fa}`
                      : `${found.recipe.title_en} — ${found.variation.name_en}`}
                  </p>
                  <p
                    className="receipt-line mt-1 text-center font-mono text-[10px] text-ink-soft"
                    style={{ "--i": 2 } as React.CSSProperties}
                    dir="ltr"
                  >
                    {new Date().toLocaleDateString(isFa ? "fa-IR" : "en-US")}
                  </p>

                  <div className="my-3 border-t-2 border-dashed border-ink/40" aria-hidden />

                  <div className="space-y-1.5">
                    {found.variation.formula.items.map((item, idx) => {
                      const ingredient = getIngredient(item.ingredient);
                      const name = ingredient
                        ? isFa
                          ? ingredient.name_fa
                          : ingredient.name_en
                        : item.ingredient;
                      return (
                        <ReceiptLine
                          key={item.ingredient}
                          i={idx + 3}
                          left={name}
                          right={fmtG(calc.grams[idx])}
                        />
                      );
                    })}
                  </div>

                  <div className="my-3 border-t-2 border-dashed border-ink/40" aria-hidden />

                  <div className="space-y-1.5">
                    <ReceiptLine
                      i={found.variation.formula.items.length + 3}
                      left={`${t(ui, "readout_total")} (${calc.sumPct.toFixed(1)}%)`}
                      right={`${calc.totalG.toFixed(0)}G`}
                      bold
                    />
                    <ReceiptLine
                      i={found.variation.formula.items.length + 4}
                      left={t(ui, "readout_hydration")}
                      right={`${calc.hyd.toFixed(1)}%`}
                    />
                    <ReceiptLine
                      i={found.variation.formula.items.length + 5}
                      left={t(ui, "readout_salt")}
                      right={`${calc.salt.toFixed(1)}%`}
                    />
                    <ReceiptLine
                      i={found.variation.formula.items.length + 6}
                      left={t(ui, "readout_per_piece")}
                      right={`${calc.pieces}×${calc.perPiece.toFixed(0)}G`}
                    />
                  </div>

                  <div className="my-3 border-t-2 border-dashed border-ink/40" aria-hidden />

                  <p
                    className="receipt-line text-center font-mono text-[9px] tracking-widest text-ink-soft"
                    style={{ "--i": found.variation.formula.items.length + 7 } as React.CSSProperties}
                    dir="ltr"
                  >
                    BYTE.RECEIPT — {vParam.toUpperCase()}
                  </p>
                </div>

                {/* MY_FORMULAS.DAT */}
                <aside className="no-print border-2 border-ink bg-surface p-4 shadow-hard">
                  <p className="font-pixel text-[9px] leading-relaxed text-ink">{t(ui, "my_formulas")}</p>
                  {savedList.length === 0 ? (
                    <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                      {t(ui, "my_empty")}
                    </p>
                  ) : (
                    <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pe-1">
                      {savedList.map((f) => (
                        <li
                          key={f.ts}
                          className="flex items-center justify-between gap-2 border-2 border-line bg-cream px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">
                              {isFa ? f.label_fa : f.label_en}
                            </p>
                            <p dir="ltr" className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                              {f.mode.toUpperCase()} · {new Date(f.ts).toLocaleDateString(isFa ? "fa-IR" : "en-US")}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onLoadSaved(f)}
                              aria-label={`${t(ui, "load")}: ${isFa ? f.label_fa : f.label_en}`}
                              className="btn-key flex h-9 w-9 items-center justify-center border-2 border-ink bg-surface text-ink hover:bg-surface-dim"
                            >
                              <FolderOpen className="h-4 w-4" aria-hidden />
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(f.ts)}
                              aria-label={`${t(ui, "delete")}: ${isFa ? f.label_fa : f.label_en}`}
                              className="btn-key flex h-9 w-9 items-center justify-center border-2 border-ink bg-surface text-brand-deep hover:bg-surface-dim"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </aside>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
