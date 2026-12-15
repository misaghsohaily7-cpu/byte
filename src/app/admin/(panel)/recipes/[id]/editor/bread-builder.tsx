"use client";

/**
 * /admin/recipes/[id] — legacy BAKERY builder (pre-R2; split into focused
 * components in Rail 11):
 *
 *   bread-builder-shared.ts  types + bread GROUPS + style constants
 *   formula-table.tsx        GroupBlock + FlatFormulaRows (baker's-% surface)
 *   hydration-calc.tsx       LiveSummaryPanel + ReceiptPreview + AddDialog
 *   …the rest (pastry/cooking/health/coffee/drinks) live in sibling files
 *
 * This shell owns state: variation selection, add/clone/delete round-trips,
 * row ops, create-on-type, the MEASURE.SYS patching, and the formula save.
 * Live hydration math projects supported quantities with curated facts and calls
 * computeBreadTotals (@/lib/bread-math — the single bread-math source).
 */
import { useMemo, useState } from "react";
import { Copy, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import {
  filterIngredientsForVertical,
  sortByRelevance,
} from "@/lib/admin/ingredient-filter";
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
import {
  computeBreadTotals,
  toNumber,
  type MathRow,
  type Target,
} from "@/lib/bread-math";
import { groupOfIngredient } from "@/lib/admin/builder-formula";
import {
  defaultMeasureMode,
  convertQuantity,
  type MeasureMode,
} from "@/lib/units";

import { FlatFormulaRows, GroupBlock } from "./formula-table";
import { AddDialog, LiveSummaryPanel, ReceiptPreview } from "./hydration-calc";
import {
  GROUPS,
  labelCls,
  numCls,
  type BuilderVariation,
  type PickerIngredient,
  type RegistryBundle,
} from "./bread-builder-shared";

export type RecipeEditorData = BuilderVariation;

/* back-compat surface (Rail 11 split) — sibling builders and tests import
 * these names from ./bread-builder */
export { GROUPS } from "./bread-builder-shared";
export type {
  BuilderVariation,
  FormulaRow,
  PickerIngredient,
  RegistryBundle,
} from "./bread-builder-shared";

type Variation = BuilderVariation;

export function BreadBuilder({
  recipeId,
  verticalId,
  servings,
  variations,
  selectedId,
  onSelect,
  onPatch,
  onVariationsChange,
  registries,
}: {
  recipeId: string;
  /** recipe's vertical — decides the default measure mode for NEW variations */
  verticalId: string;
  /** R1/P3 — family servings for the per-serving Σ chip (standard mode) */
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
  const [newRowPick, setNewRowPick] = useState<Record<string, string>>({});
  const [newRowCreate, setNewRowCreate] = useState<Record<string, string>>({});
  /* D2 — group FILTER: hides group SECTIONS via the hidden attribute only.
     Inputs stay mounted, so typed-but-unsaved values and focus survive. */
  const [groupFilter, setGroupFilter] = useState<string>("all");

  /* R2a — vertical-aware PICKER (the ingredient-search-popover fanned out in
     the extracted builders; here the dropdowns are the picker). By default
     the add-dropdowns show ONLY this recipe's world (+ shared rows); the
     ordering is the SAME pure relevance logic the admin ingredients page
     uses. The toggle is the honest escape hatch, never the default. */
  const [showAllWorlds, setShowAllWorlds] = useState(false);
  const pickerIngredients = useMemo(() => {
    const withV = (registries?.ingredients ?? []).map((i) => ({
      ...i,
      verticals: i.verticalIds ?? [],
    }));
    return showAllWorlds
      ? withV
      : sortByRelevance(filterIngredientsForVertical(withV, verticalId), verticalId);
  }, [registries, verticalId, showAllWorlds]);

  if (!selected) {
    return (
      <div className="surface-raised p-6 text-center" dir="ltr">
        <p className="mb-3 font-mono text-xs text-ink-soft">No variations yet.</p>
        <Button onClick={() => setAddOpen(true)} className="border-2 border-border bg-brand-deep font-mono text-xs uppercase text-surface shadow-hard-sm">
          <Plus className="mr-1 inline h-3.5 w-3.5" /> Add first variation
        </Button>
        <AddDialog
          open={addOpen}
          onOpenChange={setAddOpen}
          name={addName}
          onNameChange={setAddName}
          busy={busy === "addVariation"}
          onAdd={() => void addVariation()}
        />
      </div>
    );
  }

  /* ── live math ──────────────────────────────────────────── */
  // UNIFIED QUANTITY MODEL — only source-backed conversions enter mass math.
  // Ratio quantities normalize directly as relative parts; standard volume
  // rows need curated ingredient density/portion data before dough math runs.
  const unresolvedStandardIngredients = selected.measureMode === "standard"
    ? selected.formula.filter((f) => !convertQuantity(f.bakersPct, f.unit ?? "g", "g", {
        densityGperMl: f.ingredient?.densityGperMl,
        cupWeightG: f.ingredient?.cupWeightG,
        pieceWeightG: f.ingredient?.pieceWeightG,
      }))
    : [];
  const mathRows: MathRow[] = (() => {
    const rows = selected.formula.map((f) => ({
      key: f.ingredientId,
      ingredientId: f.ingredientId,
      nameFa: f.ingredient?.nameFa ?? f.ingredientId,
      nameEn: f.ingredient?.nameEn ?? f.ingredientId,
      type: f.ingredient?.type ?? "additive",
      // REG1c — hydration gate is the row's group (LIQUIDS), weighted by
      // the registry factor — same single source as the extracted builders
      group: groupOfIngredient(f.ingredient, verticalId),
      bakersPct: f.bakersPct,
      isFlour: f.isFlour,
      isWater: f.isWater,
      waterFactor: f.ingredient?.waterFactor ?? 1,
    }));
    if (selected.measureMode === "bakers") return rows;
    if (selected.measureMode === "ratio") {
      const flourParts = selected.formula.reduce((sum, f) => sum + (f.isFlour ? f.bakersPct : 0), 0);
      return rows.map((row, i) => ({
        ...row,
        bakersPct: flourParts > 0 ? (selected.formula[i].bakersPct / flourParts) * 100 : 0,
      }));
    }
    if (unresolvedStandardIngredients.length) return [];
    const grams = selected.formula.map((f) =>
      convertQuantity(f.bakersPct, f.unit ?? "g", "g", {
        densityGperMl: f.ingredient?.densityGperMl,
        cupWeightG: f.ingredient?.cupWeightG,
        pieceWeightG: f.ingredient?.pieceWeightG,
      })?.amount ?? 0,
    );
    const flourG = selected.formula.reduce(
      (sum, f, i) => sum + (f.isFlour ? grams[i] : 0),
      0,
    );
    return rows.map((r, i) => ({
      ...r,
      bakersPct: flourG > 0 ? (grams[i] / flourG) * 100 : 0,
    }));
  })();
  const target: Target | null =
    selected.targetPieces > 0 && selected.targetWeightPerPieceG > 0
      ? selected.targetPieces === 1
        ? { mode: "total", totalG: selected.targetWeightPerPieceG }
        : { mode: "pieces", pieces: selected.targetPieces, weightPerPieceG: selected.targetWeightPerPieceG }
      : null;
  const totals = computeBreadTotals(
    mathRows,
    {
      present: !!selected.prefermentType,
      type: selected.prefermentType ?? undefined,
      flourPct: selected.prefermentFlourPct ?? undefined,
      hydrationPct: selected.prefermentHydrationPct ?? undefined,
      yeastPct: selected.prefermentYeastPct ?? undefined,
    },
    target,
  );
  const flourSumOk = selected.measureMode !== "standard" || unresolvedStandardIngredients.length === 0
    ? Math.abs(totals.flourPct - 100) < 0.01
    : false;

  /* ── formula row ops (client-side; explicit save) ───────── */
  function setFormula(next: Variation["formula"]) {
    onPatch(selected.id, { formula: next, _formulaDirty: true } as Partial<Variation>);
  }

  async function saveFormula() {
    setBusy("formula");
    try {
      const res = await fetch(`/api/admin/variations/${selected.id}/formula`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: selected.formula.map((f) => ({
            ingredientId: f.ingredientId,
            bakersPct: f.bakersPct,
            isFlour: f.isFlour,
            isWater: f.isWater,
            // UNIFIED QUANTITY MODEL — unit rides on every row ("g" legacy)
            unit: f.unit ?? "g",
          })),
          // MEASURE.SYS — mode + ratio label persist with the formula save
          measureMode: selected.measureMode,
          ratioLabel:
            selected.measureMode === "ratio"
              ? selected.ratioLabel?.trim() || null
              : null,
        }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? `http-${res.status}`);
      }
      onPatch(selected.id, { _formulaDirty: false } as Partial<Variation>);
      toast({ title: "Formula saved", description: `${selected.formula.length} rows · mode ${selected.measureMode} → PostgreSQL.` });
    } catch (err) {
      const code = err instanceof Error ? err.message : "unknown";
      toast({ title: `Formula save failed (${code})`, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  /** create-on-type helper shared by the grouped + flat add paths. */
  async function createOnType(name: string, type: string, waterFactor: number): Promise<PickerIngredient | undefined> {
    const res = await fetch("/api/admin/ingredients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nameFa: name,
        nameEn: name,
        type,
        waterFactor,
        // R2a — a row created FOR this recipe joins THIS world immediately
        verticalIds: [verticalId],
      }),
    });
    if (res.status !== 201) {
      toast({ title: "Ingredient create failed", variant: "destructive" });
      return undefined;
    }
    const created = (await res.json()) as PickerIngredient;
    toast({ title: `Ingredient created: ${created.nameEn}` });
    return created;
  }

  async function addIngredientRow(groupKey: string) {
    const group = GROUPS.find((g) => g.key === groupKey)!;
    const pickedId = newRowPick[groupKey];
    const createName = newRowCreate[groupKey]?.trim();
    let ingredient = registries?.ingredients.find(
      (i) => i.id === pickedId && group.types.includes(i.type),
    );

    // create-on-type: a typed name with no registry match creates the row
    if (!ingredient && createName) {
      ingredient = await createOnType(createName, group.types[0], groupKey === "liquids" ? 1.0 : 0.0);
      if (!ingredient) return;
      setNewRowCreate((m) => ({ ...m, [groupKey]: "" }));
    }
    if (!ingredient) {
      toast({ title: "Pick an ingredient or type a new name", variant: "destructive" });
      return;
    }
    const ing = ingredient;
    if (selected.formula.some((f) => f.ingredientId === ing.id)) {
      toast({ title: "Already in the formula", variant: "destructive" });
      return;
    }
    setFormula([
      ...selected.formula,
      {
        ingredientId: ing.id,
        bakersPct: 0,
        // ratio rows default to the locked "part" unit
        unit: selected.measureMode === "ratio" ? "part" : "g",
        isFlour: ing.type === "flour",
        isWater: ing.type === "water",
        ingredient: { ...ing, defaultGroups: ing.defaultGroups ?? {} },
      },
    ]);
    setNewRowPick((m) => ({ ...m, [groupKey]: "" }));
  }

  /** UNIFIED QUANTITY MODEL — flat add for standard/ratio modes (no groups). */
  async function addFlatRow() {
    const pickedId = newRowPick["flat"];
    const createName = newRowCreate["flat"]?.trim();
    let ingredient = registries?.ingredients.find((i) => i.id === pickedId);

    // create-on-type: a typed name with no registry match creates the row
    if (!ingredient && createName) {
      ingredient = await createOnType(createName, "additive", 0.0);
      if (!ingredient) return;
      setNewRowCreate((m) => ({ ...m, flat: "" }));
    }
    if (!ingredient) {
      toast({ title: "Pick an ingredient or type a new name", variant: "destructive" });
      return;
    }
    const ing = ingredient;
    if (selected.formula.some((f) => f.ingredientId === ing.id)) {
      toast({ title: "Already in the formula", variant: "destructive" });
      return;
    }
    setFormula([
      ...selected.formula,
      {
        ingredientId: ing.id,
        bakersPct: 0,
        // ratio rows are locked to the "part" unit
        unit: selected.measureMode === "ratio" ? "part" : "g",
        isFlour: ing.type === "flour",
        isWater: ing.type === "water",
        ingredient: { ...ing, defaultGroups: ing.defaultGroups ?? {} },
      },
    ]);
    setNewRowPick((m) => ({ ...m, flat: "" }));
  }

  /** flat-row reorder — swap adjacent rows; row data preserved. */
  function moveRow(ingredientId: string, dir: -1 | 1) {
    const idx = selected.formula.findIndex((f) => f.ingredientId === ingredientId);
    const swapWith = idx + dir;
    if (idx < 0 || swapWith < 0 || swapWith >= selected.formula.length) return;
    const next = [...selected.formula];
    [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
    setFormula(next);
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
          // UNIFIED QUANTITY MODEL — vertical default (server derives the
          // same value; overridable in MEASURE.SYS)
          measureMode: defaultMeasureMode(verticalId),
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
    setBusy("clone");
    try {
      const res = await fetch(`/api/admin/variations/${selected.id}/clone`, { method: "POST" });
      const data = (await res.json()) as { id?: string; slug?: string };
      if (res.status === 201 && data.id) {
        // refetch the full recipe server state for the clone (formula rows came back)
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
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "network error — retry",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    setDeleteOpen(false);
  }
  }

  return (
    <div className="space-y-4" dir="ltr" data-number-locale="latin">
      <AddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        name={addName}
        onNameChange={setAddName}
        busy={busy === "addVariation"}
        onAdd={() => void addVariation()}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete variation?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              «{selected.nameEn}» + its formula rows and steps are removed (cascade).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void deleteCurrent();
              }}
              className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* variation selector + actions */}
      <div className="flex flex-wrap items-center gap-2 surface-raised p-3">
        <div className="flex flex-wrap gap-1">
          {variations.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(v.id)}
              aria-pressed={v.id === selected.id}
              className={cn(
                "min-h-[34px] border-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider",
                v.id === selected.id ? "border-border bg-ink text-cream" : "border-line bg-cream text-ink-soft hover:border-border hover:text-ink",
              )}
            >
              {v.nameEn}
              {v._formulaDirty ? " •" : ""}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-1.5">
          <Button variant="outline" onClick={() => setAddOpen(true)} className="min-h-[34px] border-2 border-border bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
            <Plus className="mr-0.5 inline h-3 w-3" /> add
          </Button>
          <Button variant="outline" onClick={() => void cloneCurrent()} disabled={busy === "clone"} className="min-h-[34px] border-2 border-border bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
            {busy === "clone" ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Copy className="mr-0.5 inline h-3 w-3" />} clone
          </Button>
          <Button variant="outline" onClick={() => setDeleteOpen(true)} className="min-h-[34px] border-2 border-brand-deep bg-cream px-2 font-mono text-[10px] font-bold uppercase text-brand-deep shadow-hard-sm">
            <Trash2 className="mr-0.5 inline h-3 w-3" /> delete
          </Button>
        </div>
      </div>

      {/* bakers keeps the 2-col live-math grid; standard/ratio go single-column */}
      <div className={cn("grid gap-4", selected.measureMode === "bakers" && "xl:grid-cols-[minmax(0,1fr)_320px]")}>
        {/* ── left: builder groups ─────────────────────────── */}
        <div className="min-w-0 space-y-4">
          {/* identity + target */}
          <div className="grid gap-3 surface-raised p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelCls}>نام واریاسیون (FA)</Label>
              <Input dir="rtl" value={selected.nameFa} onChange={(e) => onPatch(selected.id, { nameFa: e.target.value })} className="h-9 border-2 border-border bg-cream text-right text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Variation name (EN)</Label>
              <Input value={selected.nameEn} onChange={(e) => onPatch(selected.id, { nameEn: e.target.value })} className="h-9 border-2 border-border bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Slug (within /recipes/{"{recipe}"}/…)</Label>
              <Input value={selected.slug} onChange={(e) => onPatch(selected.id, { slug: e.target.value })} className="h-9 border-2 border-border bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Source / منبع</Label>
              <Input value={selected.source} onChange={(e) => onPatch(selected.id, { source: e.target.value })} className="h-9 border-2 border-border bg-cream text-sm" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className={labelCls}>TARGET · هدف</Label>
              <div className="flex flex-wrap items-center gap-2">
                <span className="border-2 border-border bg-cream px-2 py-1 font-mono text-[10px] font-bold uppercase">
                  {selected.targetPieces === 1 && selected.targetWeightPerPieceG > 0
                    ? `mode: TOTAL ${selected.targetWeightPerPieceG}g`
                    : `mode: PIECES × WEIGHT`}
                </span>
                <label className="flex items-center gap-1 font-mono text-[10px] uppercase text-ink-soft">
                  pieces
                  <Input
                    inputMode="numeric"
                    aria-label="target pieces"
                    value={String(selected.targetPieces)}
                    onChange={(e) => onPatch(selected.id, { targetPieces: Math.max(0, Math.round(toNumber(e.target.value))) })}
                    className={cn(numCls, "w-20 px-2 text-right")}
                  />
                </label>
                <label className="flex items-center gap-1 font-mono text-[10px] uppercase text-ink-soft">
                  g/piece (or total when pieces=1)
                  <Input
                    inputMode="decimal"
                    aria-label="grams per piece"
                    value={String(selected.targetWeightPerPieceG)}
                    onChange={(e) => onPatch(selected.id, { targetWeightPerPieceG: toNumber(e.target.value) })}
                    className={cn(numCls, "w-24 px-2 text-right")}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* MEASURE.SYS — unified quantity model (per-variation) */}
          <div className="surface-raised p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest">MEASURE.SYS — quantity model</h3>
              <span className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-ink-soft">
                default: {defaultMeasureMode(verticalId)}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Select
                value={selected.measureMode}
                onValueChange={(v) => {
                  const mode = v as MeasureMode;
                  onPatch(selected.id, {
                    measureMode: mode,
                    // ratio label only makes sense in ratio mode
                    ...(mode === "ratio" ? {} : { ratioLabel: null }),
                  } as Partial<Variation>);
                }}
              >
                <SelectTrigger aria-label="measure mode" className="h-9 w-44 border-2 border-border bg-cream font-mono text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-2 border-border font-mono text-[11px]">
                  <SelectItem value="bakers">bakers · درصد آرد</SelectItem>
                  <SelectItem value="standard">standard · مقدار + واحد</SelectItem>
                  <SelectItem value="ratio">ratio · پارت</SelectItem>
                </SelectContent>
              </Select>
              {selected.measureMode === "ratio" && (
                <Input
                  value={selected.ratioLabel ?? ""}
                  onChange={(e) => onPatch(selected.id, { ratioLabel: e.target.value || null } as Partial<Variation>)}
                  placeholder='ratio label, e.g. "1:15"'
                  aria-label="ratio label"
                  className="h-9 w-44 border-2 border-border bg-cream font-mono text-[11px]"
                />
              )}
              {selected.measureMode === "ratio" && (
                <span className="font-mono text-[10px] uppercase text-ink-soft">units locked to &quot;part&quot;</span>
              )}
            </div>
            {selected.measureMode !== "bakers" && (
              <p className="mt-2 font-mono text-[9px] leading-relaxed text-ink-soft">
                Same-dimension conversions are exact. Volume-to-weight needs curated ingredient data; ratio parts stay relative.
              </p>
            )}
            {unresolvedStandardIngredients.length > 0 && (
              <p role="status" className="mt-3 border-s-4 border-brand bg-brand/10 p-3 text-xs leading-6 text-ink">
                Dough totals are paused because these ingredients need verified density or portion data: {unresolvedStandardIngredients.map((f) => f.ingredient?.nameEn ?? f.ingredientId).join(", ")}.
              </p>
            )}
          </div>

          {/* formula — mode-aware (UNIFIED QUANTITY MODEL) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-widest">
                {selected.measureMode === "bakers"
                  ? "FORMULA.SYS — BAKER'S MATH"
                  : selected.measureMode === "standard"
                    ? "FORMULA.SYS — INGREDIENTS"
                    : "FORMULA.SYS — RATIO"}
              </h2>
              {/* R2a — vertical-aware picker + the honest escape hatch */}
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                  {showAllWorlds
                    ? "picker: every registry row"
                    : `picker: world «${verticalId}» + shared`}
                </span>
                <button
                  type="button"
                  aria-pressed={showAllWorlds}
                  onClick={() => setShowAllWorlds((w) => !w)}
                  title="Show ingredients from every world (for misclassified rows)"
                  className={cn(
                    "pressable-sm min-h-[26px] border-2 px-2 font-mono text-[9px] font-bold uppercase tracking-widest",
                    showAllWorlds ? "border-border bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink",
                  )}
                >
                  ALL WORLDS · <span dir="rtl">همه‌ی جهان‌ها</span>
                </button>
              </div>
            </div>
            {selected.measureMode === "bakers" ? (
              <div className="space-y-3">
                {/* D2 — group filter chips (state-only; hidden sections keep
                    their mounted inputs, so focus and typed values survive) */}
                <div className="flex flex-wrap gap-1" role="group" aria-label="Filter formula groups">
                  {(["all", ...GROUPS.map((g) => g.key)] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGroupFilter(key)}
                      aria-pressed={groupFilter === key}
                      className={cn(
                        "pressable-sm min-h-[32px] border-2 border-border px-2 font-mono text-[10px] font-bold uppercase tracking-widest",
                        groupFilter === key ? "bg-ink text-cream" : "bg-surface hover:bg-surface-dim",
                      )}
                    >
                      {key.toUpperCase()}
                    </button>
                  ))}
                </div>
                {GROUPS.map((g) => (
                  <div key={g.key} hidden={groupFilter !== "all" && groupFilter !== g.key}>
                    <GroupBlock
                      groupKey={g.key}
                      measureMode={selected.measureMode}
                      formula={selected.formula}
                      registryIngredients={pickerIngredients}
                      pick={newRowPick[g.key] ?? ""}
                      createName={newRowCreate[g.key] ?? ""}
                      {...(g.key === "flours" ? { flourPct: totals.flourPct, flourSumOk } : {})}
                      onPick={(v) => setNewRowPick((m) => ({ ...m, [g.key]: v }))}
                      onCreateName={(v) => setNewRowCreate((m) => ({ ...m, [g.key]: v }))}
                      onAddRow={() => void addIngredientRow(g.key)}
                      onRowPct={(ingredientId, value) =>
                        setFormula(
                          selected.formula.map((x) =>
                            x.ingredientId === ingredientId ? { ...x, bakersPct: toNumber(value) } : x,
                          ),
                        )
                      }
                      onRowUnit={(ingredientId, unit) =>
                        setFormula(
                          selected.formula.map((x) =>
                            x.ingredientId === ingredientId ? { ...x, unit } : x,
                          ),
                        )
                      }
                      onRowRemove={(ingredientId) =>
                        setFormula(selected.formula.filter((x) => x.ingredientId !== ingredientId))
                      }
                    />
                  </div>
                ))}
              </div>
            ) : (
              <FlatFormulaRows
                measureMode={selected.measureMode}
                formula={selected.formula}
                registryIngredients={pickerIngredients}
                servings={servings}
                ratioLabel={selected.ratioLabel}
                pick={newRowPick["flat"] ?? ""}
                createName={newRowCreate["flat"] ?? ""}
                onPick={(v) => setNewRowPick((m) => ({ ...m, flat: v }))}
                onCreateName={(v) => setNewRowCreate((m) => ({ ...m, flat: v }))}
                onAdd={() => void addFlatRow()}
                onAmount={(ingredientId, value) =>
                  setFormula(
                    selected.formula.map((x) =>
                      x.ingredientId === ingredientId ? { ...x, bakersPct: toNumber(value) } : x,
                    ),
                  )
                }
                onUnit={(ingredientId, unit) =>
                  setFormula(
                    selected.formula.map((x) =>
                      x.ingredientId === ingredientId ? { ...x, unit } : x,
                    ),
                  )
                }
                onMove={moveRow}
                onRemove={(ingredientId) =>
                  setFormula(selected.formula.filter((x) => x.ingredientId !== ingredientId))
                }
              />
            )}
          </div>

          {/* preferment + leavening hydration */}
          <div className="grid gap-3 surface-raised p-4 sm:grid-cols-2">
            <div className="space-y-3 sm:col-span-2">
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest">PREFERMENT · خمیر مقدم (auto-folded)</h3>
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
              <Input
                inputMode="decimal"
                value={String(selected.starterHydrationPct ?? "")}
                onChange={(e) => onPatch(selected.id, { starterHydrationPct: toNumber(e.target.value) || null })}
                className={cn(numCls, "w-32 px-2 text-right")}
              />
            </div>
          </div>

          {/* topping + baking profile + pro notes */}
          <div className="grid gap-3 surface-raised p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelCls}>TOPPING / GLAZE (FA)</Label>
              <Textarea
                dir="rtl"
                value={typeof selected.topping === "object" && selected.topping && "fa" in (selected.topping as Record<string, unknown>) ? String((selected.topping as Record<string, unknown>).fa ?? "") : ""}
                onChange={(e) => onPatch(selected.id, { topping: { ...(typeof selected.topping === "object" && selected.topping ? selected.topping : {}), fa: e.target.value } })}
                className="min-h-[70px] border-2 border-border bg-cream text-right text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>TOPPING / GLAZE (EN)</Label>
              <Textarea
                value={typeof selected.topping === "object" && selected.topping && "en" in (selected.topping as Record<string, unknown>) ? String((selected.topping as Record<string, unknown>).en ?? "") : ""}
                onChange={(e) => onPatch(selected.id, { topping: { ...(typeof selected.topping === "object" && selected.topping ? selected.topping : {}), en: e.target.value } })}
                className="min-h-[70px] border-2 border-border bg-cream text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>BAKING PROFILE — temp °C / time min / note</Label>
              <div className="flex gap-2">
                <Input
                  inputMode="numeric"
                  aria-label="bake temp c"
                  value={String((selected.bakingProfile as { tempC?: number } | null)?.tempC ?? "")}
                  onChange={(e) => onPatch(selected.id, { bakingProfile: { ...(typeof selected.bakingProfile === "object" && selected.bakingProfile ? selected.bakingProfile : {}), tempC: toNumber(e.target.value) } })}
                  className={cn(numCls, "w-20 px-2 text-right")}
                />
                <Input
                  inputMode="numeric"
                  aria-label="bake time min"
                  value={String((selected.bakingProfile as { timeMin?: number } | null)?.timeMin ?? "")}
                  onChange={(e) => onPatch(selected.id, { bakingProfile: { ...(typeof selected.bakingProfile === "object" && selected.bakingProfile ? selected.bakingProfile : {}), timeMin: toNumber(e.target.value) } })}
                  className={cn(numCls, "w-20 px-2 text-right")}
                />
                <Input
                  aria-label="bake note"
                  value={String((selected.bakingProfile as { note?: string } | null)?.note ?? "")}
                  onChange={(e) => onPatch(selected.id, { bakingProfile: { ...(typeof selected.bakingProfile === "object" && selected.bakingProfile ? selected.bakingProfile : {}), note: e.target.value } })}
                  placeholder="steam / stone / …"
                  className={cn(numCls, "flex-1 px-2 text-xs")}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>PRO NOTES (FA) — premium</Label>
              <Textarea
                dir="rtl"
                value={selected.proNotesFa ?? ""}
                onChange={(e) => onPatch(selected.id, { proNotesFa: e.target.value || null })}
                className="min-h-[70px] border-2 border-border bg-cream text-right text-sm"
              />
            </div>
          </div>

          {/* explicit formula save */}
          <div className="flex items-center gap-3">
            <Button
              onClick={() => void saveFormula()}
              disabled={busy === "formula" || !selected._formulaDirty}
              className={cn(
                "min-h-[40px] border-2 border-border px-4 font-mono text-[11px] font-bold uppercase tracking-widest shadow-hard-sm",
                selected._formulaDirty ? "bg-brand-deep text-surface hover:bg-brand-deep" : "bg-ink text-cream",
              )}
            >
              {busy === "formula" ? <LoaderCircle className="mr-1 inline h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1 inline h-3.5 w-3.5" />}
              Save formula ({selected.formula.length} rows)
            </Button>
            <span className={cn("font-mono text-[10px] uppercase", selected._formulaDirty ? "text-crust" : "text-leaf-deep")}>
              {selected._formulaDirty ? "unsaved rows — formulas never autosave" : "formula in sync"}
            </span>
          </div>
        </div>

        {/* ── right: LIVE PANEL — baker's math only (UQM: no hydration
            summary for standard/ratio; the Σ chip lives on the rows) ── */}
        {selected.measureMode === "bakers" && (
        <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start" aria-label="Live formula summary">
          {unresolvedStandardIngredients.length ? (
            <p role="status" className="surface-raised border-s-4 border-brand p-4 text-sm leading-6">
              Live dough math and the grams receipt are hidden until every standard unit can be converted with verified ingredient data.
            </p>
          ) : (
            <>
              <LiveSummaryPanel totals={totals} flourSumOk={flourSumOk} />
              <ReceiptPreview totals={totals} />
            </>
          )}
        </aside>
        )}
      </div>
    </div>
  );
}
