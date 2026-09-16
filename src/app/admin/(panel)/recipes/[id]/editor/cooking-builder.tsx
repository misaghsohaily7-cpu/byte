"use client";

/**
 * cooking-builder.tsx — THE dedicated COOKING builder (R2b-3).
 *
 * Cooking has NO dough math. This surface forbids the bread/pastry metrics
 * entirely — no BAKER'S % column, no flour lock, no Σ% verdict, no
 * hydration/ferment/starter wording. What a pot needs instead:
 *   - KITCHEN.FORMULA: AMOUNT + UNIT per row (units registry vocabulary:
 *     g · ml · piece · cup · tsp · tbsp), the 10-group kitchen palette
 *   - Σ WEIGHT converted through @/lib/units (volume rows × curated
 *     density when present; count rows EXCLUDED and disclosed, never
 *     silently grammed) · PER SERVING (÷ family servings, 0 → "—") ·
 *     PREP/COOK from the family fields
 *   - the same R2a world-aware picker, the same save contract
 *     (measureMode "standard" — the amount lives in the bakersPct column,
 *     exactly how the generic flat rows already store it)
 *
 * Health/coffee/drinks still render BreadBuilder until R2b-4.
 */

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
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
import { toNumber } from "@/lib/bread-math";
import { UNITS, type UnitKey } from "@/lib/units";
import {
  filterIngredientsForVertical,
  sortByRelevance,
} from "@/lib/admin/ingredient-filter";
import {
  COOKING_GROUPS,
  COOKING_UNIT_KEYS,
  groupOfIngredient,
  kitchenSummary,
  needsMapping,
  perServingChip,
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

export const KITCHEN_GROUPS = COOKING_GROUPS;

const numCls = "h-9 border-2 border-ink bg-cream font-mono text-sm";
const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";

export function CookingBuilder({
  recipeId,
  verticalId,
  variations,
  selectedId,
  onSelect,
  onPatch,
  onVariationsChange,
  registries,
  servings = 0,
  prepMin = 0,
  cookMin = 0,
}: {
  recipeId: string;
  /** always "cooking" — the dispatcher guarantees it */
  verticalId: string;
  variations: Variation[];
  selectedId: string;
  onSelect: (id: string) => void;
  onPatch: (vid: string, patch: Partial<Variation>) => void;
  onVariationsChange: (next: Variation[]) => void;
  registries: RegistryBundle | null;
  /** family cooking facts — displayed, edited in the BASE/FAMILY tabs */
  servings?: number;
  prepMin?: number;
  cookMin?: number;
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
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [showAllWorlds, setShowAllWorlds] = useState(false);

  const groupOf = (ing: PickerIngredient | undefined | null) =>
    groupOfIngredient(ing, verticalId);

  /* ── Σ WEIGHT through the units registry — NO dough math anywhere ── */
  const rows = selected?.formula ?? [];
  const { totalG, countOnly } = kitchenSummary(
    rows.map((f) => ({
      amount: f.bakersPct, // standard mode: the AMOUNT lives in this column
      unit: f.unit ?? "g",
      densityGperMl: f.ingredient?.densityGperMl,
    })),
  );
  const perServing = perServingChip(totalG, servings);

  /* ── world-aware add list (same pure rule as every builder) ──── */
  const addOptions = useMemo(() => {
    const withV = (registries?.ingredients ?? []).map((i) => ({
      ...i,
      verticals: i.verticalIds ?? [],
    }));
    const scoped = showAllWorlds
      ? withV
      : sortByRelevance(filterIngredientsForVertical(withV, verticalId), verticalId);
    return scoped.filter((o) => !rows.some((f) => f.ingredientId === o.id));
  }, [registries, verticalId, showAllWorlds, rows]);

  /* ── row ops ─────────────────────────────────────────────────── */
  function setFormula(next: FormulaRow[]) {
    if (!selected) return;
    onPatch(selected.id, { formula: next, _formulaDirty: true } as Partial<Variation>);
  }
  const setRowAmount = (id: string, value: string) =>
    setFormula(
      rows.map((x) => (x.ingredientId === id ? { ...x, bakersPct: toNumber(value) } : x)),
    );
  const setRowUnit = (id: string, unit: string) =>
    setFormula(rows.map((x) => (x.ingredientId === id ? { ...x, unit } : x)));
  const removeRow = (id: string) => setFormula(rows.filter((x) => x.ingredientId !== id));

  /* R2b-6 — SANDBOX add: names typed inline, ingredient created UNCURATED
   * (no world) → keeps its needs-mapping badge until ONT3b promotes it. */
  const addSandboxRow = useSandboxRow({
    verticalId,
    rows,
    setFormula,
    onCreated: (name) => toast({ title: `Sandbox row added: ${name}` }),
    onError: () => toast({ title: "Ingredient create failed", variant: "destructive" }),
  });
  const renameRow = (id: string, names: { nameFa: string; nameEn: string }) =>
    setFormula(
      rows.map((x) =>
        x.ingredientId === id
          ? { ...x, ingredient: x.ingredient ? { ...x.ingredient, ...names } : x.ingredient }
          : x,
      ),
    );
  function moveRow(id: string, dir: -1 | 1) {
    const idx = rows.findIndex((f) => f.ingredientId === id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= rows.length) return;
    const next = [...rows];
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setFormula(next);
  }

  async function addRow() {
    if (!selected) return;
    const picked = registries?.ingredients.find((i) => i.id === newPick);
    let ing: PickerIngredient | undefined = picked;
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
    if (rows.some((f) => f.ingredientId === ing!.id)) {
      toast({ title: "Already in the recipe", variant: "destructive" });
      return;
    }
    // kitchen default unit: water-like → ml, everything else → g
    const unit = ing.type === "water" ? "ml" : "g";
    setFormula([
      ...rows,
      {
        ingredientId: ing.id,
        bakersPct: 0,
        unit,
        isFlour: false,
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
          rows: rows.map((f) => ({
            ingredientId: f.ingredientId,
            bakersPct: f.bakersPct,
            // flags ride the loaded rows — a save must not rewrite ontology
            // metadata the kitchen surface never renders
            isFlour: f.isFlour,
            isWater: f.isWater || f.ingredient?.type === "water",
            unit: f.unit ?? "g",
          })),
          measureMode: "standard",
          ratioLabel: null,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      onPatch(selected.id, { _formulaDirty: false } as Partial<Variation>);
      toast({
        title: "Recipe rows saved",
        description: `${rows.length} rows · amount + unit → PostgreSQL.`,
      });
    } catch {
      toast({ title: "Save failed", variant: "destructive" });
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
          measureMode: "standard",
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
    groupFilter === "all" ? rows : rows.filter((f) => groupOf(f.ingredient) === groupFilter);

  return (
    <div className="space-y-4" dir="ltr">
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
              «{selected?.nameEn}» + its recipe rows and steps are removed (cascade).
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

      {/* ── COOKING.BUILDER header: SERVINGS · PREP · COOK · WEIGHT · PER SERVING ── */}
      <div className="flex flex-wrap items-center gap-2 border-2 border-ink bg-ink p-3 text-cream shadow-hard">
        <h2 className="font-mono text-sm font-bold uppercase tracking-[0.2em]">
          COOKING.BUILDER · <span dir="rtl">آشپزی</span>
        </h2>
        <span className="border-2 border-cream/40 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest">
          MODE: STANDARD
        </span>
        <span className="border-2 border-cream/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream/80">
          {`servings ${servings > 0 ? servings : "—"}`}
        </span>
        <span className="border-2 border-cream/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream/80">
          {`prep ${prepMin}m · cook ${cookMin}m`}
        </span>
        <span className="border-2 border-cream/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream/80">
          {`total weight ${totalG.toFixed(0)} g`}
        </span>
        <span className="border-2 border-cream/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cream/80">
          {`per serving ${perServing ?? "—"}`}
        </span>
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
            {busy === "clone" ? <LoaderCircle className="inline h-3 w-3 animate-spin" /> : "+"}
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
          <div className="space-y-4">
            {/* identity — name/slug/source only (no dough target fields here) */}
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
            </div>

            {/* ── KITCHEN.FORMULA ────────────────────────────────── */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-widest">
                  KITCHEN.FORMULA — <span dir="rtl">مواد اولیه</span>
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

              {/* the 10-group kitchen palette */}
              <div className="flex flex-wrap gap-1" role="group" aria-label="Filter recipe rows by group">
                {(["all", ...KITCHEN_GROUPS.map((g) => g.key)] as const).map((key) => {
                  const fa = KITCHEN_GROUPS.find((g) => g.key === key)?.fa;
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
                  <caption className="sr-only">Kitchen recipe rows</caption>
                  <thead>
                    <tr className="border-b-2 border-ink bg-surface-dim text-left">
                      {["#", "INGREDIENT", "GROUP", "AMOUNT", "UNIT", ""].map((h, i) => (
                        <th key={i} scope="col" className={cn("px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-widest", i >= 3 && "text-right")}>
                          {h}
                          {h === "INGREDIENT" && <span className="ml-1 opacity-60">[reg✓]</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((f) => {
                      const idx = rows.indexOf(f) + 1;
                      const grp = groupOf(f.ingredient);
                      const unit = f.unit ?? "g";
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
                            <Input
                              inputMode="decimal"
                              aria-label={`amount for ${f.ingredient?.nameEn ?? f.ingredientId}`}
                              value={String(f.bakersPct)}
                              onChange={(e) => setRowAmount(f.ingredientId, e.target.value)}
                              className={cn(numCls, "w-24 px-2 text-right")}
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Select value={unit} onValueChange={(u) => setRowUnit(f.ingredientId, u)}>
                              <SelectTrigger
                                dir="ltr"
                                aria-label={`unit for ${f.ingredient?.nameEn ?? f.ingredientId}`}
                                className="h-8 w-24 border-2 border-ink bg-cream font-mono text-[11px]"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="border-2 border-ink font-mono text-[11px]" dir="ltr">
                                {COOKING_UNIT_KEYS.map((u) => (
                                  <SelectItem key={u} value={u} textValue={u}>
                                    {/* registry vocabulary: key + bilingual labels */}
                                    <span>{u} · <span dir="rtl">{UNITS[u as UnitKey].fa}</span> · {UNITS[u as UnitKey].en}</span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="w-24 px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" aria-label={`move up ${f.ingredient?.nameEn ?? f.ingredientId}`} disabled={idx === 1} onClick={() => moveRow(f.ingredientId, -1)} className="p-1 text-ink-soft hover:text-ink disabled:opacity-30">
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" aria-label={`move down ${f.ingredient?.nameEn ?? f.ingredientId}`} disabled={idx === rows.length} onClick={() => moveRow(f.ingredientId, 1)} className="p-1 text-ink-soft hover:text-ink disabled:opacity-30">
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
                          <PixelCrumb size={72} className="mx-auto mb-3" title="CRUMB waits for rows" />
                          <p dir="rtl" className="font-mono text-xs font-bold text-ink-soft">
                            هنوز ردیفی اضافه نشده
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                            {rows.length === 0 ? "No rows added yet" : `No rows in ${groupFilter}`}
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="flex flex-wrap items-center gap-1.5 border-t-2 border-line p-3">
                  {sandboxMode === "sandbox" ? (
                    <SandboxAddRow
                      groups={COOKING_GROUPS}
                      onAdd={async (draft) => {
                        await addSandboxRow(draft);
                      }}
                    />
                  ) : (
                    <>
                  <Select value={newPick} onValueChange={setNewPick}>
                    <SelectTrigger aria-label="add kitchen ingredient" className="h-8 w-52 border-2 border-ink bg-cream font-mono text-[11px]">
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
                      aria-label="new recipe ingredient name"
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

            {/* pro notes (premium) — the only free-text block on this surface */}
            <div className="grid gap-3 border-2 border-ink bg-surface p-4 shadow-hard">
              <div className="space-y-1.5">
                <Label className={labelCls}>PRO NOTES (FA) — premium</Label>
                <Textarea dir="rtl" value={selected.proNotesFa ?? ""} onChange={(e) => onPatch(selected.id, { proNotesFa: e.target.value || null })} className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm" />
              </div>
            </div>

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
                {`Save rows (${rows.length})`}
              </Button>
              <span className={cn("font-mono text-[10px] uppercase", selected._formulaDirty ? "text-crust" : "text-leaf-deep")}>
                {selected._formulaDirty ? "unsaved rows — recipes never autosave" : "rows in sync"}
              </span>
            </div>
          </div>

          {/* ── LIVE SUMMARY: weight-first, never dough math ──────── */}
          <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start" aria-label="Live recipe summary">
            <div className="space-y-2 border-2 border-ink bg-ink p-4 text-cream shadow-hard">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cream/60">live summary</h3>
              <p dir="rtl" className="font-mono text-[9px] uppercase tracking-wider text-cream/50">
                RECOMPUTES ON EVERY KEYSTROKE / محاسبه زنده
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ["Σ weight", `${totalG.toFixed(0)} g`],
                  ["per serving", perServing ?? "—"],
                  ["servings", servings > 0 ? String(servings) : "—"],
                  ["prep + cook", `${prepMin + cookMin} min`],
                ] as const).map(([label, value]) => (
                  <div key={label} className="border border-cream/25 p-2">
                    <p className="font-mono text-[9px] uppercase tracking-wider text-cream/50">{label}</p>
                    <p className="font-mono text-lg font-bold leading-tight">{value}</p>
                  </div>
                ))}
              </div>
              {countOnly > 0 && (
                <p className="border-2 border-cream/25 p-2 font-mono text-[9px] uppercase tracking-wider text-cream/60" role="note">
                  {`+${countOnly} count-only row(s) — pieces are not mass-convertible`}
                </p>
              )}
              <p className="font-mono text-[9px] leading-relaxed text-cream/50">
                grams via the units registry (water basis: ml≈1 g · tsp 5 g · tbsp 15 g · cup 240 g); volume rows use the registry density when curated.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
