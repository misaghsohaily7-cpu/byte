"use client";

/**
 * bakery-builder.tsx — THE dedicated BAKERY builder (R2b-1).
 *
 * Extracted from BreadBuilder for the ONE vertical that outgrew the generic
 * surface: baker's-% is not a "mode" here, it is the world's physics. So:
 *   - single FORMULA table with GROUP chips (no mode switch, no flat rows)
 *   - FLOURS rows: the lone flour is the 100% BASE — locked, grey, not
 *     editable (blends of ≥2 flours stay editable; their Σ is the check)
 *   - LIVE SUMMARY owned by the bakery math (FLOUR Σ · HYDRATION · SALT ·
 *     YEAST · PER PIECE · TOTAL + the red Σ≠100 alarm)
 *   - BAKERY vocabulary ONLY (INGREDIENT_GROUP_VOCAB.bakery + fallbacks)
 *
 * All six verticals now own dedicated surfaces (R2b-1..5); BreadBuilder
 * stays as the fallback for unknown ids + the legacy form host. The pure
 * helpers (groupOfIngredient / applyFlourLock / leavenPct) are exported for
 * vitest — structure is owned here, math still comes from @/lib/bread-math.
 * R2b-6 wires the shared SANDBOX mode (editor/sandbox-row.tsx).
 */

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import {
  computeBreadTotals,
  toNumber,
  type MathRow,
  type Target,
} from "@/lib/bread-math";
import {
  filterIngredientsForVertical,
  sortByRelevance,
} from "@/lib/admin/ingredient-filter";
import {
  applyFlourLock,
  BAKERY_GROUPS,
  flourVerdict,
  groupOfIngredient,
  needsMapping,
} from "@/lib/admin/builder-formula";
import type {
  BuilderVariation as Variation,
  FormulaRow,
  PickerIngredient,
  RegistryBundle,
} from "./bread-builder";
import {
  SandboxAddRow,
  SandboxBadge,
  SandboxNameEdit,
  SandboxToggle,
  useSandboxRow,
  type SandboxMode,
} from "./sandbox-row";

/* R2b-2 — the flour lock, the Σ-flour verdict and group resolution are now
 * SHARED with PastryBuilder (@/lib/admin/builder-formula). Re-exported here
 * so this surface's contract — and its pinned tests — stay put. */
export { applyFlourLock, BAKERY_GROUPS, groupOfIngredient };

/** Σ% of LEAVENING rows (registry type or curated group) — bakery only. */
export function leavenPct(
  rows: { isFlour?: boolean; bakersPct: number; ingredient?: PickerIngredient | null }[],
  groups: (ing: PickerIngredient | undefined | null) => string,
): number {
  return rows.reduce((sum, r) => {
    const ing = r.ingredient as PickerIngredient | undefined | null;
    return ing && (ing.type === "leaven" || groups(ing) === "LEAVENING")
      ? sum + r.bakersPct
      : sum;
  }, 0);
}

const numCls = "h-9 border-2 border-ink bg-cream font-mono text-sm";
const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";

export function BakeryBuilder({
  recipeId,
  verticalId,
  variations,
  selectedId,
  onSelect,
  onPatch,
  onVariationsChange,
  registries,
}: {
  recipeId: string;
  /** always "bakery" — the dispatcher guarantees it */
  verticalId: string;
  /** dispatcher parity: per-serving chip lives in the flat builder */
  servings?: number;
  variations: Variation[];
  selectedId: string;
  onSelect: (id: string) => void;
  onPatch: (vid: string, patch: Partial<Variation>) => void;
  onVariationsChange: (next: Variation[]) => void;
  registries: RegistryBundle | null;
}) {
  const { toast } = useToast();
  const selected = variations.find((v) => v.id === selectedId) ?? variations[0] ?? null;
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState({ fa: "", en: "" });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [newPick, setNewPick] = useState("");
  const [newName, setNewName] = useState("");
  const [sandboxMode, setSandboxMode] = useState<SandboxMode>("registry");
  /* D2 heritage: group chips narrow the TABLE (row visibility), state-only */
  const [groupFilter, setGroupFilter] = useState<string>("all");
  /* R2a heritage: vertical-aware picker + its honest escape hatch */
  const [showAllWorlds, setShowAllWorlds] = useState(false);

  const groupOf = (ing: PickerIngredient | undefined | null) =>
    groupOfIngredient(ing, verticalId);

  /* ── flour lock + live math (bakers is the ONLY mode) ─────────── */
  const isFlourRow = (f: FormulaRow) => f.isFlour || f.ingredient?.type === "flour";
  const formula = useMemo(() => applyFlourLock(selected?.formula ?? [], isFlourRow), [selected?.formula]);
  const singleFlour = formula.filter(isFlourRow).length === 1;

  const mathRows: MathRow[] = formula.map((f) => ({
    key: f.ingredientId,
    ingredientId: f.ingredientId,
    nameFa: f.ingredient?.nameFa ?? f.ingredientId,
    nameEn: f.ingredient?.nameEn ?? f.ingredientId,
    type: f.ingredient?.type ?? "additive",
    // REG1c — the hydration gate keys on the row's bakery group (LIQUIDS),
    // not its registry type, so a dairy-typed milk row counts at 0.87
    group: groupOfIngredient(f.ingredient, verticalId),
    bakersPct: f.bakersPct,
    isFlour: isFlourRow(f),
    isWater: f.isWater || f.ingredient?.type === "water",
    waterFactor: f.ingredient?.waterFactor ?? 1,
  }));
  const target: Target | null =
    selected && selected.targetPieces > 0 && selected.targetWeightPerPieceG > 0
      ? selected.targetPieces === 1
        ? { mode: "total", totalG: selected.targetWeightPerPieceG }
        : {
            mode: "pieces",
            pieces: selected.targetPieces,
            weightPerPieceG: selected.targetWeightPerPieceG,
          }
      : null;
  const totals = computeBreadTotals(
    mathRows,
    {
      present: !!selected?.prefermentType,
      type: selected?.prefermentType ?? undefined,
      flourPct: selected?.prefermentFlourPct ?? undefined,
      hydrationPct: selected?.prefermentHydrationPct ?? undefined,
      yeastPct: selected?.prefermentYeastPct ?? undefined,
    },
    target,
  );
  const flourLine = flourVerdict(totals.flourPct);
  const yeast = leavenPct(formula, groupOf);
  const gramsOf = (pct: number) =>
    totals.totalFlourG > 0 ? `${((totals.totalFlourG * pct) / 100).toFixed(0)} g` : "—";

  /* ── vertical-aware add list (the SAME pure rule as the generic builder) */
  const addOptions = useMemo(() => {
    const withV = (registries?.ingredients ?? []).map((i) => ({
      ...i,
      verticals: i.verticalIds ?? [],
    }));
    const scoped = showAllWorlds
      ? withV
      : sortByRelevance(filterIngredientsForVertical(withV, verticalId), verticalId);
    return scoped.filter((o) => !formula.some((f) => f.ingredientId === o.id));
  }, [registries, verticalId, showAllWorlds, formula]);

  /* ── row ops ─────────────────────────────────────────────────── */
  function setFormula(next: FormulaRow[]) {
    if (!selected) return;
    onPatch(selected.id, { formula: next, _formulaDirty: true } as Partial<Variation>);
  }
  const setRowPct = (id: string, value: string) =>
    setFormula(
      formula.map((x) => (x.ingredientId === id ? { ...x, bakersPct: toNumber(value) } : x)),
    );
  const removeRow = (id: string) => setFormula(formula.filter((x) => x.ingredientId !== id));

  /* R2b-6 — SANDBOX add: names typed inline, ingredient created UNCURATED
   * (no world) → the row keeps its needs-mapping badge until ONT3b. */
  const addSandboxRow = useSandboxRow({
    verticalId,
    rows: formula,
    setFormula,
    onCreated: (name) => toast({ title: `Sandbox row added: ${name}` }),
    onError: () => toast({ title: "Ingredient create failed", variant: "destructive" }),
  });
  const renameRow = (id: string, names: { nameFa: string; nameEn: string }) =>
    setFormula(
      formula.map((x) =>
        x.ingredientId === id
          ? { ...x, ingredient: x.ingredient ? { ...x.ingredient, ...names } : x.ingredient }
          : x,
      ),
    );
  function moveRow(id: string, dir: -1 | 1) {
    const idx = formula.findIndex((f) => f.ingredientId === id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= formula.length) return;
    const next = [...formula];
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setFormula(next);
  }

  async function addRow() {
    if (!selected) return;
    const picked = registries?.ingredients.find((i) => i.id === newPick);
    let ing: PickerIngredient | undefined = picked;
    // create-on-type: a typed name with no registry match creates the row —
    // R2a rule: it joins THIS world immediately (never left unmapped)
    if (!ing && newName.trim()) {
      const res = await fetch("/api/admin/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: newName.trim(),
          nameEn: newName.trim(),
          type: "additive",
          waterFactor: 0.0,
          verticalIds: [verticalId],
        }),
      });
      if (res.status !== 201) {
        toast({ title: "Ingredient create failed", variant: "destructive" });
        return;
      }
      const created = (await res.json()) as PickerIngredient;
      ing = { ...created, verticalIds: created.verticalIds ?? [verticalId] };
      toast({ title: `Ingredient created: ${ing.nameEn}` });
      setNewName("");
    }
    if (!ing) {
      toast({ title: "Pick an ingredient or type a new name", variant: "destructive" });
      return;
    }
    if (formula.some((f) => f.ingredientId === ing!.id)) {
      toast({ title: "Already in the formula", variant: "destructive" });
      return;
    }
    const isFlour = ing.type === "flour";
    setFormula([
      ...formula,
      {
        ingredientId: ing.id,
        // a NEW flour balances itself: 100 split evenly across flours
        bakersPct: isFlour ? 100 / (formula.filter(isFlourRow).length + 1) : 0,
        unit: "g",
        isFlour,
        isWater: ing.type === "water",
        ingredient: { ...ing, defaultGroups: ing.defaultGroups ?? {} },
      },
    ]);
    setNewPick("");
  }

  async function saveFormula() {
    if (!selected) return;
    setBusy("formula");
    try {
      const res = await fetch(`/api/admin/variations/${selected.id}/formula`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: formula.map((f) => ({
            ingredientId: f.ingredientId,
            bakersPct: f.bakersPct,
            isFlour: isFlourRow(f),
            isWater: f.isWater || f.ingredient?.type === "water",
            unit: f.unit ?? "g",
          })),
          // the bakery builder OWNS its mode: always bakers
          measureMode: "bakers",
          ratioLabel: null,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      // push the locked flour value back into state so "in sync" is true
      onPatch(selected.id, { formula, _formulaDirty: false } as Partial<Variation>);
      toast({
        title: "Formula saved",
        description: `${formula.length} rows · bakers % → PostgreSQL.`,
      });
    } catch {
      toast({ title: "Formula save failed", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  async function addVariation() {
    if (!addName.fa.trim() && !addName.en.trim()) return;
    setBusy("addVariation");
    try {
      const res = await fetch(`/api/admin/recipes/${recipeId}/variations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameFa: addName.fa || addName.en, nameEn: addName.en || addName.fa }),
      });
      const data = (await res.json()) as { id?: string; slug?: string };
      if (res.status === 201 && data.id) {
        const created: Variation = {
          id: data.id,
          slug: data.slug ?? "variation",
          nameFa: addName.fa || addName.en,
          nameEn: addName.en || addName.fa,
          source: "",
          targetPieces: 1,
          targetWeightPerPieceG: 0,
          fermentType: "room",
          fermentHours: 0,
          fermentTempC: 22,
          steps: [],
          published: false,
          isPro: false,
          statusFa: "draft",
          statusEn: "draft",
          proNotesFa: null,
          proNotesEn: null,
          prefermentType: null,
          prefermentFlourPct: null,
          prefermentHydrationPct: null,
          prefermentYeastPct: null,
          starterHydrationPct: null,
          topping: null,
          bakingProfile: null,
          measureMode: "bakers",
          ratioLabel: null,
          formula: [],
          updatedAt: new Date().toISOString(),
        };
        onVariationsChange([...variations, created]);
        onSelect(created.id);
        setAddOpen(false);
        setAddName({ fa: "", en: "" });
        toast({ title: "Variation added (draft)" });
      } else {
        toast({ title: "Add failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function cloneCurrent() {
    if (!selected) return;
    setBusy("clone");
    try {
      const res = await fetch(`/api/admin/variations/${selected.id}/clone`, { method: "POST" });
      const data = (await res.json()) as { id?: string };
      if (res.status === 201 && data.id) {
        const full = await fetch(`/api/admin/recipes/${recipeId}`).then((r) => r.json());
        if (full?.recipe) {
          onVariationsChange(full.recipe.variations);
          onSelect(data.id);
          toast({ title: "Variation cloned (draft)" });
        }
      } else {
        toast({ title: "Clone failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function deleteCurrent() {
    if (!selected) return;
    setBusy("delete");
    try {
      const res = await fetch(`/api/admin/variations/${selected.id}`, { method: "DELETE" });
      if (res.ok) {
        const rest = variations.filter((v) => v.id !== selected.id);
        onVariationsChange(rest);
        onSelect(rest[0]?.id ?? "");
        toast({ title: "Variation deleted" });
      } else {
        toast({ title: "Delete failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
      setDeleteOpen(false);
    }
  }

  const visible =
    groupFilter === "all"
      ? formula
      : formula.filter((f) => groupOf(f.ingredient) === groupFilter);

  return (
    <div className="space-y-4" dir="ltr">
      {/* dialogs (variation add / delete) — same flow as the generic builder */}
      <AlertDialog open={addOpen} onOpenChange={setAddOpen}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New variation</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 font-mono text-xs">
                <Input dir="rtl" value={addName.fa} onChange={(e) => setAddName((x) => ({ ...x, fa: e.target.value }))} placeholder="نام فارسی" className="h-9 border-2 border-ink bg-cream text-right" />
                <Input value={addName.en} onChange={(e) => setAddName((x) => ({ ...x, en: e.target.value }))} placeholder="English name" className="h-9 border-2 border-ink bg-cream font-mono" />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void addVariation(); }}
              disabled={busy === "addVariation" || (!addName.fa.trim() && !addName.en.trim())}
              className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface"
            >
              {busy === "addVariation" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Add draft variation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete variation?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              «{selected?.nameEn}» + its formula rows and steps are removed (cascade).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void deleteCurrent(); }} disabled={busy === "delete"} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── BAKERY.BUILDER header: mode + target + live HYD/SALT chips ── */}
      <div className="flex flex-wrap items-center gap-2 border-2 border-ink bg-ink p-3 text-cream shadow-hard">
        <h2 className="font-mono text-sm font-bold uppercase tracking-[0.2em]">
          BAKERY.BUILDER · <span dir="rtl">نانوایی</span>
        </h2>
        <span className="border-2 border-cream/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">
          MODE: BAKERS %
        </span>
        {selected && (
          <>
            <span className="border-2 border-cream/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream/80">
              target {selected.targetPieces} × {selected.targetWeightPerPieceG} g
            </span>
            <span className="border-2 border-cream/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream/80">
              hyd {totals.totalHydrationPct.toFixed(1)}%
            </span>
            <span
              className={cn(
                "border-2 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider",
                totals.saltPct <= 3 ? "border-cream/25 text-cream/80" : "border-brand text-cream",
              )}
            >
              salt {totals.saltPct.toFixed(2)}%
            </span>
          </>
        )}
        <SandboxToggle mode={sandboxMode} onModeChange={setSandboxMode} />
        <div className="ml-auto flex flex-wrap gap-1">
          {variations.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(v.id)}
              aria-pressed={v.id === selected?.id}
              className={cn(
                "pressable-sm min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase tracking-wider",
                v.id === selected?.id
                  ? "border-cream bg-cream text-ink"
                  : "border-cream/30 text-cream/70 hover:border-cream hover:text-cream",
              )}
            >
              {v.nameEn}
              {v._formulaDirty ? " •" : ""}
            </button>
          ))}
          <button type="button" onClick={() => setAddOpen(true)} aria-label="add variation" className="min-h-[30px] border-2 border-cream/30 px-2 font-mono text-[10px] font-bold uppercase text-cream/70 hover:border-cream hover:text-cream">
            <Plus className="inline h-3 w-3" />
          </button>
          <button type="button" onClick={() => void cloneCurrent()} disabled={busy === "clone" || !selected} aria-label="clone variation" className="min-h-[30px] border-2 border-cream/30 px-2 font-mono text-[10px] font-bold uppercase text-cream/70 hover:border-cream hover:text-cream disabled:opacity-40">
            {busy === "clone" ? <LoaderCircle className="inline h-3 w-3 animate-spin" /> : <Copy className="inline h-3 w-3" />}
          </button>
          <button type="button" onClick={() => setDeleteOpen(true)} disabled={!selected} aria-label="delete variation" className="min-h-[30px] border-2 border-brand px-2 font-mono text-[10px] font-bold uppercase text-cream/70 hover:text-cream disabled:opacity-40">
            <Trash2 className="inline h-3 w-3" />
          </button>
        </div>
      </div>

      {!selected ? (
        <div className="border-2 border-ink bg-surface p-6 text-center shadow-hard">
          <p className="mb-3 font-mono text-xs text-ink-soft">No variations yet.</p>
          <Button onClick={() => setAddOpen(true)} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface shadow-hard-sm">
            <Plus className="mr-1 inline h-3.5 w-3.5" /> Add first variation
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          {/* ── left column ─────────────────────────────────────── */}
          <div className="space-y-4">
            {/* identity + TARGET (the bakery header chips REFLECT it; editing lives here) */}
            <div className="grid gap-3 border-2 border-ink bg-surface p-4 shadow-hard sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className={labelCls}>نام واریاسیون (FA)</Label>
                <Input dir="rtl" value={selected.nameFa} onChange={(e) => onPatch(selected.id, { nameFa: e.target.value })} className="h-9 border-2 border-ink bg-cream text-right text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls}>Variation name (EN)</Label>
                <Input value={selected.nameEn} onChange={(e) => onPatch(selected.id, { nameEn: e.target.value })} className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls}>Slug</Label>
                <Input value={selected.slug} onChange={(e) => onPatch(selected.id, { slug: e.target.value })} className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls}>Source / منبع</Label>
                <Input value={selected.source} onChange={(e) => onPatch(selected.id, { source: e.target.value })} className="h-9 border-2 border-ink bg-cream text-sm" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className={labelCls}>TARGET · هدف (pieces × g/piece)</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1 font-mono text-[10px] uppercase text-ink-soft">
                    pieces
                    <Input inputMode="numeric" aria-label="target pieces" value={String(selected.targetPieces)} onChange={(e) => onPatch(selected.id, { targetPieces: Math.max(0, Math.round(toNumber(e.target.value))) })} className={cn(numCls, "w-20 px-2 text-right")} />
                  </label>
                  <label className="flex items-center gap-1 font-mono text-[10px] uppercase text-ink-soft">
                    g/piece (or total when pieces=1)
                    <Input inputMode="decimal" aria-label="grams per piece" value={String(selected.targetWeightPerPieceG)} onChange={(e) => onPatch(selected.id, { targetWeightPerPieceG: toNumber(e.target.value) })} className={cn(numCls, "w-24 px-2 text-right")} />
                  </label>
                </div>
              </div>
            </div>

            {/* ── BAKERY.FORMULA ─────────────────────────────────── */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-widest">
                  BAKERY.FORMULA — <span dir="rtl">فرمول نانوایی</span>
                </h2>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                    {showAllWorlds ? "picker: every registry row" : `picker: world «${verticalId}» + shared`}
                  </span>
                  <button
                    type="button"
                    aria-pressed={showAllWorlds}
                    onClick={() => setShowAllWorlds((w) => !w)}
                    title="Show ingredients from every world (for misclassified rows)"
                    className={cn(
                      "pressable-sm min-h-[26px] border-2 px-2 font-mono text-[9px] font-bold uppercase tracking-widest",
                      showAllWorlds ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
                    )}
                  >
                    ALL WORLDS · <span dir="rtl">همه‌ی جهان‌ها</span>
                  </button>
                </div>
              </div>

              {/* group filter chips — the 8 bakery groups, bilingual */}
              <div className="flex flex-wrap gap-1" role="group" aria-label="Filter formula rows by group">
                {(["all", ...BAKERY_GROUPS.map((g) => g.key)] as const).map((key) => {
                  const fa = BAKERY_GROUPS.find((g) => g.key === key)?.fa;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGroupFilter(key)}
                      aria-pressed={groupFilter === key}
                      className={cn(
                        "pressable-sm min-h-[30px] border-2 border-ink px-2 font-mono text-[9px] font-bold uppercase tracking-widest",
                        groupFilter === key ? "bg-ink text-cream" : "bg-surface hover:bg-surface-dim",
                      )}
                    >
                      {key}
                      {fa && <span dir="rtl" className="ml-1 opacity-70">{fa}</span>}
                    </button>
                  );
                })}
              </div>

              <div className="border-2 border-ink bg-surface shadow-hard">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Bakery formula rows</caption>
                  <thead>
                    <tr className="border-b-2 border-ink bg-surface-dim text-left">
                      {["#", "INGREDIENT", "GROUP", "BAKER'S %", "= GRAMS", ""].map((h, i) => (
                        <th key={i} scope="col" className={cn("px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-widest", i >= 3 && "text-right")}>
                          {h}
                          {h === "INGREDIENT" && <span className="ml-1 opacity-60">[reg✓]</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((f) => {
                      const idx = formula.indexOf(f) + 1;
                      const grp = groupOf(f.ingredient);
                      const locked = isFlourRow(f) && singleFlour;
                      return (
                        <tr key={f.ingredientId} className="border-b border-line last:border-b-0">
                          <td dir="ltr" className="w-8 px-3 py-2 text-center font-mono text-[10px] font-bold text-ink-soft">{idx}</td>
                          <td className="px-3 py-2">
                            <span dir="rtl" className="text-xs font-semibold">{f.ingredient?.nameFa ?? f.ingredientId}</span>
                            <span className="ml-1.5 font-mono text-[10px] text-ink-soft">{f.ingredient?.nameEn ?? ""}</span>
                            {f.ingredient &&
                              (needsMapping(f.ingredient) ? (
                                <>
                                  <SandboxBadge />
                                  <SandboxNameEdit
                                    ingredient={f.ingredient}
                                    onSaved={(names) => renameRow(f.ingredientId, names)}
                                  />
                                </>
                              ) : (
                                <span className="ml-1.5 border border-leaf-deep bg-leaf/10 px-1 font-mono text-[8px] font-bold uppercase text-leaf-deep">reg✓</span>
                              ))}
                          </td>
                          <td className="px-3 py-2">
                            <span className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-ink-soft">{grp}</span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Input
                                inputMode="decimal"
                                aria-label={`baker's pct for ${f.ingredient?.nameEn ?? f.ingredientId}`}
                                value={String(f.bakersPct)}
                                disabled={locked}
                                onChange={(e) => setRowPct(f.ingredientId, e.target.value)}
                                className={cn(
                                  numCls,
                                  "w-24 px-2 text-right",
                                  locked && "cursor-not-allowed border-line bg-surface-dim text-ink-soft",
                                )}
                              />
                              <span className="font-mono text-[10px] text-ink-soft">%</span>
                            </div>
                          </td>
                          <td dir="ltr" className="px-3 py-2 text-right font-mono text-xs font-bold">
                            {gramsOf(f.bakersPct)}
                          </td>
                          <td className="w-24 px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              {/* ⠿ reorder (keyboard-accessible arrows) + ✕ remove.
                                  ⧉ copy is deliberately absent: rows are keyed by
                                  ingredient, duplicate rows are impossible. */}
                              <button type="button" aria-label={`move up ${f.ingredient?.nameEn ?? f.ingredientId}`} disabled={idx === 1} onClick={() => moveRow(f.ingredientId, -1)} className="p-1 text-ink-soft hover:text-ink disabled:opacity-30">
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" aria-label={`move down ${f.ingredient?.nameEn ?? f.ingredientId}`} disabled={idx === formula.length} onClick={() => moveRow(f.ingredientId, 1)} className="p-1 text-ink-soft hover:text-ink disabled:opacity-30">
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" aria-label={`remove ${f.ingredient?.nameEn ?? f.ingredientId}`} onClick={() => removeRow(f.ingredientId)} className="p-1 text-brand-deep hover:text-brand">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {visible.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center">
                          {/* CRUMB — the mascot, the documented empty-state art */}
                          <PixelCrumb size={72} className="mx-auto mb-3" title="CRUMB waits for rows" />
                          <p dir="rtl" className="font-mono text-xs font-bold text-ink-soft">
                            هنوز ردیفی اضافه نشده
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                            {formula.length === 0 ? "No rows added yet" : `No rows in ${groupFilter}`}
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* add row — REGISTRY picker, or the SANDBOX inline editor */}
                <div className="flex flex-wrap items-center gap-1.5 border-t-2 border-line p-3">
                  {sandboxMode === "sandbox" ? (
                    <SandboxAddRow
                      groups={BAKERY_GROUPS}
                      onAdd={async (draft) => {
                        await addSandboxRow(draft);
                      }}
                    />
                  ) : (
                    <>
                  <Select value={newPick} onValueChange={setNewPick}>
                    <SelectTrigger aria-label="add bakery ingredient" className="h-8 w-52 border-2 border-ink bg-cream font-mono text-[11px]">
                      <SelectValue placeholder="+ pick from registry…" />
                    </SelectTrigger>
                    <SelectContent className="max-h-52 border-2 border-ink font-mono text-[11px]">
                      {addOptions.length === 0 && (
                        <p className="px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                          nothing left in this world — toggle ALL WORLDS
                        </p>
                      )}
                      {addOptions.map((o) => (
                        <SelectItem key={o.id} value={o.id} textValue={`${o.nameEn} — ${o.nameFa}`}>
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate">{o.nameEn} · <span dir="rtl">{o.nameFa}</span></span>
                            <span className="shrink-0 border border-line bg-cream px-1 text-[8px] font-bold uppercase opacity-70">{groupOf(o)}</span>
                            {(o.verticalIds ?? []).slice(0, 4).map((v) => (
                              <span key={v} className="shrink-0 text-[8px] uppercase tracking-wide opacity-50">{v}</span>
                            ))}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!addOptions.some((o) => o.id === newPick) && (
                    <Input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="…or new name (creates)"
                      aria-label="new formula ingredient name"
                      className="h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]"
                    />
                  )}
                  <Button variant="outline" onClick={() => void addRow()} className="min-h-[32px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
                    <Plus className="mr-0.5 inline h-3 w-3" /> add
                  </Button>
                  <span className="font-mono text-[9px] uppercase text-ink-soft">
                    group = curated default, else registry type
                  </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* PREFERMENT · the bakery's own folding math */}
            <div className="grid gap-3 border-2 border-ink bg-surface p-4 shadow-hard sm:grid-cols-2">
              <div className="space-y-3 sm:col-span-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest">PREFERMENT · <span dir="rtl">خمیر مقدم</span> (auto-folded)</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="space-y-1">
                    <Label className={labelCls}>type</Label>
                    <Input value={selected.prefermentType ?? ""} onChange={(e) => onPatch(selected.id, { prefermentType: e.target.value || null })} placeholder="biga/poolish/levain…" className={cn(numCls, "px-2 text-xs")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>flour %</Label>
                    <Input inputMode="decimal" value={String(selected.prefermentFlourPct ?? "")} onChange={(e) => onPatch(selected.id, { prefermentFlourPct: toNumber(e.target.value) || null })} className={cn(numCls, "px-2 text-right")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>hydration %</Label>
                    <Input inputMode="decimal" value={String(selected.prefermentHydrationPct ?? "")} onChange={(e) => onPatch(selected.id, { prefermentHydrationPct: toNumber(e.target.value) || null })} className={cn(numCls, "px-2 text-right")} />
                  </div>
                  <div className="space-y-1">
                    <Label className={labelCls}>yeast %</Label>
                    <Input inputMode="decimal" value={String(selected.prefermentYeastPct ?? "")} onChange={(e) => onPatch(selected.id, { prefermentYeastPct: toNumber(e.target.value) || null })} className={cn(numCls, "px-2 text-right")} />
                  </div>
                </div>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className={labelCls}>STARTER / LEVAIN hydration % (leavening group)</Label>
                <Input inputMode="decimal" value={String(selected.starterHydrationPct ?? "")} onChange={(e) => onPatch(selected.id, { starterHydrationPct: toNumber(e.target.value) || null })} className={cn(numCls, "w-32 px-2 text-right")} />
              </div>
            </div>

            {/* topping + baking + pro notes */}
            <div className="grid gap-3 border-2 border-ink bg-surface p-4 shadow-hard sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className={labelCls}>TOPPING / GLAZE (FA)</Label>
                <Textarea dir="rtl" value={typeof selected.topping === "object" && selected.topping && "fa" in (selected.topping as Record<string, unknown>) ? String((selected.topping as Record<string, unknown>).fa ?? "") : ""} onChange={(e) => onPatch(selected.id, { topping: { ...(typeof selected.topping === "object" && selected.topping ? selected.topping : {}), fa: e.target.value } })} className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls}>TOPPING / GLAZE (EN)</Label>
                <Textarea value={typeof selected.topping === "object" && selected.topping && "en" in (selected.topping as Record<string, unknown>) ? String((selected.topping as Record<string, unknown>).en ?? "") : ""} onChange={(e) => onPatch(selected.id, { topping: { ...(typeof selected.topping === "object" && selected.topping ? selected.topping : {}), en: e.target.value } })} className="min-h-[70px] border-2 border-ink bg-cream text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls}>BAKING PROFILE — temp °C / time min / note</Label>
                <div className="flex gap-2">
                  <Input inputMode="numeric" aria-label="bake temp c" value={String((selected.bakingProfile as { tempC?: number } | null)?.tempC ?? "")} onChange={(e) => onPatch(selected.id, { bakingProfile: { ...(typeof selected.bakingProfile === "object" && selected.bakingProfile ? selected.bakingProfile : {}), tempC: toNumber(e.target.value) } })} className={cn(numCls, "w-20 px-2 text-right")} />
                  <Input inputMode="numeric" aria-label="bake time min" value={String((selected.bakingProfile as { timeMin?: number } | null)?.timeMin ?? "")} onChange={(e) => onPatch(selected.id, { bakingProfile: { ...(typeof selected.bakingProfile === "object" && selected.bakingProfile ? selected.bakingProfile : {}), timeMin: toNumber(e.target.value) } })} className={cn(numCls, "w-20 px-2 text-right")} />
                  <Input aria-label="bake note" value={String((selected.bakingProfile as { note?: string } | null)?.note ?? "")} onChange={(e) => onPatch(selected.id, { bakingProfile: { ...(typeof selected.bakingProfile === "object" && selected.bakingProfile ? selected.bakingProfile : {}), note: e.target.value } })} placeholder="steam / stone / …" className={cn(numCls, "flex-1 px-2 text-xs")} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className={labelCls}>PRO NOTES (FA) — premium</Label>
                <Textarea dir="rtl" value={selected.proNotesFa ?? ""} onChange={(e) => onPatch(selected.id, { proNotesFa: e.target.value || null })} className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
              </div>
            </div>

            {/* save bar */}
            <div className="flex items-center gap-3">
              <Button
                onClick={() => void saveFormula()}
                disabled={busy === "formula" || !selected._formulaDirty}
                className={cn(
                  "min-h-[40px] border-2 border-ink px-4 font-mono text-[11px] font-bold uppercase tracking-widest shadow-hard-sm",
                  selected._formulaDirty ? "bg-brand text-surface hover:bg-brand-deep" : "bg-ink text-cream",
                )}
              >
                {busy === "formula" ? <LoaderCircle className="mr-1 inline h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1 inline h-3.5 w-3.5" />}
                Save formula ({formula.length} rows)
              </Button>
              <span className={cn("font-mono text-[10px] uppercase", selected._formulaDirty ? "text-crust" : "text-leaf-deep")}>
                {selected._formulaDirty ? "unsaved rows — formulas never autosave" : "formula in sync"}
              </span>
            </div>
          </div>

          {/* ── right: LIVE SUMMARY (bakery-owned) ────────────────── */}
          <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start" aria-label="Live formula summary">
            <div className="space-y-2 border-2 border-ink bg-ink p-4 text-cream shadow-hard">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cream/60">live summary</h3>
              <p dir="rtl" className="font-mono text-[9px] uppercase tracking-wider text-cream/50">
                RECOMPUTES ON EVERY KEYSTROKE / محاسبه زنده
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ["flour Σ", `${totals.flourPct.toFixed(1)}%`, flourLine.ok],
                  ["hydration (water)", `${totals.waterHydrationPct.toFixed(1)}%`, true],
                  ["hydration (total)", `${totals.totalHydrationPct.toFixed(1)}%`, true],
                  ["salt", `${totals.saltPct.toFixed(2)}%`, totals.saltPct <= 3],
                  ["yeast", `${yeast.toFixed(2)}%`, yeast <= 3],
                  ["dough Σ%", `${totals.totalDoughPct.toFixed(0)}%`, true],
                  ["per piece", totals.perPieceG !== null ? `${totals.perPieceG.toFixed(0)}g` : "—", true],
                  ["total", totals.totalDoughG > 0 ? `${totals.totalDoughG.toFixed(0)}g` : "—", true],
                ] as const).map(([label, value, ok]) => (
                  <div key={label} className={cn("border p-2", ok ? "border-cream/25" : "border-brand")}>
                    <p className="font-mono text-[9px] uppercase tracking-wider text-cream/50">{label}</p>
                    <p className="font-mono text-lg font-bold leading-tight">{value}</p>
                  </div>
                ))}
              </div>
              {/* Σ% ALARM — the shared flour-sum referee (red when broken) */}
              <div
                className={cn(
                  "border-2 p-2 font-mono text-[10px] font-bold uppercase tracking-widest",
                  flourLine.ok ? "border-cream/25 text-cream/70" : "border-brand bg-brand/20 text-cream",
                )}
                role="status"
              >
                {flourLine.text}
              </div>
              <p className="font-mono text-[9px] text-cream/50">
                total flour {totals.totalFlourG > 0 ? `${totals.totalFlourG.toFixed(0)} g` : "—"}
              </p>
            </div>

            <div className="border-2 border-ink bg-surface p-4 shadow-hard">
              <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">receipt preview (grams)</h3>
              <ul className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs">
                {totals.receipt.map((r) => (
                  <li key={r.nameEn} className="flex items-center justify-between gap-2 border-b border-line pb-1">
                    <span dir="rtl" className="min-w-0 flex-1 truncate">{r.nameFa}</span>
                    <span className="shrink-0 text-ink-soft">{r.pct.toFixed(1)}%</span>
                    <span className="w-16 shrink-0 text-right font-bold">{r.grams > 0 ? r.grams.toFixed(0) : "—"}</span>
                  </li>
                ))}
                {totals.prefermentReceipt.map((p) => (
                  <li key={p.labelEn} className="flex items-center justify-between gap-2 border-b border-dashed border-line pb-1 text-crust">
                    <span dir="rtl" className="min-w-0 flex-1 truncate">{p.labelFa} ↺</span>
                    <span className="w-16 shrink-0 text-right font-bold">{p.grams > 0 ? p.grams.toFixed(0) : "—"}</span>
                  </li>
                ))}
                {totals.receipt.length === 0 && <li className="text-ink-soft">no rows yet</li>}
              </ul>
              <p className="mt-2 font-mono text-[9px] leading-relaxed text-ink-soft">
                factors come from the ingredient registry (milk 0.87 · yogurt 0.85 · egg 0.75) — no hardcoded math in UI.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
