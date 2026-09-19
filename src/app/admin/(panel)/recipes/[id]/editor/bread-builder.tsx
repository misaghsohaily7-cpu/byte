"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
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
import type { AdminRecipeFull } from "@/lib/repositories/recipes";
import {
  UNIT_ENUM,
  defaultMeasureMode,
  quantityToGrams,
  SELECTABLE_UNIT_KEYS,
  toGramsPer,
  UNITS,
  type MeasureMode,
} from "@/lib/units";

type Variation = AdminRecipeFull["variations"][number] & { _formulaDirty?: boolean };
/** Picker row — the registry fields the builder reads; R2a: verticalIds
 *  optional so create-on-type responses (no worlds yet) stay structural. */
export type PickerIngredient = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  verticalIds?: string[];
  /** R2b — vertical → default builder-group token (ONT1 curated data) */
  defaultGroups?: Record<string, string>;
  /** R2b-3 — registry density (g/ml), kitchen Σ-WEIGHT volume conversion */
  densityGperMl?: number | null;
  /** R2b-4 — per-100g facts (null until ONT3) + EU-14 allergen slugs */
  caloriesPer100g?: number | null;
  proteinPer100g?: number | null;
  carbsPer100g?: number | null;
  fatPer100g?: number | null;
  tagSlugs?: string[];
  /** server-classified subset of tagSlugs with Tag.group === "allergen" */
  allergenTagSlugs?: string[];
};
export type BuilderVariation = Variation;
export type RegistryBundle = {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  /** ONT1 — `group` rides the admin bundle (allergen multiselect source) */
  tags: { id: string; slug: string; nameFa: string; nameEn: string; group?: string | null }[];
  ingredients: PickerIngredient[];
  recipesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
  articlesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
  productsLight: { id: string; slug: string; nameFa: string; nameEn: string }[];
};

/** Bread Builder groups (spec S1–S13) → registry ingredient types. */
const GROUPS: { key: string; label: string; types: string[] }[] = [
  { key: "flours", label: "FLOURS · آردها", types: ["flour"] },
  { key: "liquids", label: "LIQUIDS · مایعات", types: ["water"] },
  { key: "leavening", label: "LEAVENING · ورزآورنده", types: ["leaven"] },
  { key: "salt", label: "SALT · نمک", types: ["salt"] },
  { key: "fats", label: "FATS · چربی‌ها", types: ["fat"] },
  { key: "sweeteners", label: "SWEETENERS · شیرین‌کننده", types: ["additive"] },
  { key: "addins", label: "ADD-INS · افزنی‌ها", types: ["additive"] },
];

export type FormulaRow = AdminRecipeFull["variations"][number]["formula"][number];

const numCls = "h-9 border-2 border-ink bg-cream font-mono text-sm";
const labelCls = "font-mono text-[10px] uppercase tracking-wider text-ink-soft";

/**
 * TASK 1 FIX (input reset bug) — GroupBlock + AddDialog hoisted to module
 * scope. They were declared INSIDE BreadBuilder, so every parent render
 * (including each keystroke in any controlled input) produced a NEW
 * component identity and React unmounted/remounted the whole subtree —
 * the focused input lost focus and its DOM value was wiped. Module scope
 * keeps a stable identity across renders, so typing works normally.
 */
function GroupBlock({
  groupKey,
  measureMode,
  formula,
  registryIngredients,
  pick,
  createName,
  flourPct,
  flourSumOk,
  onPick,
  onCreateName,
  onAddRow,
  onRowPct,
  onRowUnit,
  onRowRemove,
}: {
  groupKey: string;
  /** UNIFIED QUANTITY MODEL — decides the row quantity input */
  measureMode: MeasureMode;
  formula: FormulaRow[];
  registryIngredients: RegistryBundle["ingredients"];
  pick: string;
  createName: string;
  /** provided only for the FLOURS group (Σ badge) */
  flourPct?: number;
  flourSumOk?: boolean;
  onPick: (value: string) => void;
  onCreateName: (value: string) => void;
  onAddRow: () => void;
  onRowPct: (ingredientId: string, value: string) => void;
  onRowUnit: (ingredientId: string, unit: string) => void;
  onRowRemove: (ingredientId: string) => void;
}) {
  const group = GROUPS.find((g) => g.key === groupKey)!;
  const rows = formula.filter((f) => f.ingredient && group.types.includes(f.ingredient.type));
  const options = registryIngredients.filter(
    (i) => group.types.includes(i.type) && !formula.some((f) => f.ingredientId === i.id),
  );
  const pickedOption = options.find((o) => o.id === pick);

  return (
    <div className="space-y-2 border-2 border-line bg-surface p-3">
      <div className="flex items-center justify-between">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-widest">{group.label}</h3>
        {flourPct !== undefined && (
          <span
            className={cn(
              "border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase",
              flourSumOk ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-brand bg-brand/10 text-brand-deep",
            )}
          >
            Σ {flourPct.toFixed(1)}% {flourSumOk ? "= 100 ✓" : "≠ 100"}
          </span>
        )}
      </div>
      {rows.length === 0 && (
        <p className="font-mono text-[10px] text-ink-soft">empty — add a row below</p>
      )}
      {rows.map((f, i) => (
        <div key={f.ingredientId} className="flex items-center gap-2">
          {/* D2 — per-group 1-based row index (mono, decorative) */}
          <span
            dir="ltr"
            aria-hidden
            className="w-5 shrink-0 text-center font-mono text-[10px] font-bold text-ink-soft"
          >
            {i + 1}
          </span>
          <span dir="rtl" className="min-w-0 flex-1 truncate text-xs font-semibold">{f.ingredient?.nameFa}</span>
          <span className="hidden font-mono text-[10px] text-ink-soft sm:block">
            {f.ingredient?.type === "water" ? `×${f.ingredient?.waterFactor.toFixed(2)}` : ""}
          </span>
          {measureMode === "bakers" ? (
            <>
              <Input
                inputMode="decimal"
                aria-label={`baker's pct for ${f.ingredient?.nameEn}`}
                value={String(f.bakersPct)}
                onChange={(e) => onRowPct(f.ingredientId, e.target.value)}
                className={cn(numCls, "w-24 px-2 text-right")}
              />
              <span className="font-mono text-[10px] text-ink-soft">%</span>
            </>
          ) : measureMode === "standard" ? (
            <>
              <Input
                inputMode="decimal"
                aria-label={`quantity for ${f.ingredient?.nameEn}`}
                value={String(f.bakersPct)}
                onChange={(e) => onRowPct(f.ingredientId, e.target.value)}
                className={cn(numCls, "w-20 px-2 text-right")}
              />
              <Select
                value={f.unit ?? "g"}
                onValueChange={(v) => onRowUnit(f.ingredientId, v)}
              >
                <SelectTrigger aria-label={`unit for ${f.ingredient?.nameEn}`} className="h-9 w-28 border-2 border-ink bg-cream font-mono text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-52 border-2 border-ink font-mono text-[11px]">
                  {SELECTABLE_UNIT_KEYS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {k} · {UNITS[k].fa}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          ) : (
            <>
              <Input
                inputMode="decimal"
                aria-label={`parts for ${f.ingredient?.nameEn}`}
                value={String(f.bakersPct)}
                onChange={(e) => onRowPct(f.ingredientId, e.target.value)}
                className={cn(numCls, "w-20 px-2 text-right")}
              />
              <span className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-soft">part</span>
            </>
          )}
          <button
            type="button"
            aria-label={`remove ${f.ingredient?.nameEn}`}
            onClick={() => onRowRemove(f.ingredientId)}
            className="p-1 text-brand-deep hover:text-brand"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5 border-t-2 border-line pt-2">
        <Select value={pick} onValueChange={(v) => onPick(v)}>
          <SelectTrigger aria-label={`add ${groupKey} ingredient`} className="h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]">
            <SelectValue placeholder="+ pick from registry…" />
          </SelectTrigger>
          <SelectContent className="max-h-52 border-2 border-ink font-mono text-[11px]">
            {options.length === 0 && (
              <p className="px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                nothing left in this group/world — toggle ALL WORLDS
              </p>
            )}
            {options.map((o) => (
              /* R2a visual row: bilingual name + type + worlds (textValue
                 keeps the CLOSED trigger clean — chips show when open) */
              <SelectItem key={o.id} value={o.id} textValue={`${o.nameEn} — ${o.nameFa}`}>
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate">{o.nameEn} · <span dir="rtl">{o.nameFa}</span></span>
                  <span className="shrink-0 border border-line bg-cream px-1 text-[8px] font-bold uppercase opacity-70">{o.type}</span>
                  {(o.verticalIds ?? []).slice(0, 4).map((v) => (
                    <span key={v} className="shrink-0 text-[8px] uppercase tracking-wide opacity-50">{v}</span>
                  ))}
                  {(o.verticalIds ?? []).length === 0 && (
                    <span className="shrink-0 text-[8px] uppercase tracking-wide text-brand-deep opacity-70">no world</span>
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!pickedOption && (
          <Input
            value={createName}
            onChange={(e) => onCreateName(e.target.value)}
            placeholder="…or new name (creates)"
            aria-label={`new ${groupKey} ingredient name`}
            className="h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]"
          />
        )}
        <Button
          variant="outline"
          onClick={onAddRow}
          className="min-h-[32px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm"
        >
          <Plus className="mr-0.5 inline h-3 w-3" /> add
        </Button>
      </div>
    </div>
  );
}

/**
 * UNIFIED QUANTITY MODEL — flat repeater for the NON-baker modes
 * (standard: ingredient + amount + unit · ratio: ingredient + parts).
 * Module scope like GroupBlock: stable identity across renders, so the
 * focused input never remounts (TASK 1 lesson).
 */
function FlatFormulaRows({
  measureMode,
  formula,
  registryIngredients,
  pick,
  createName,
  servings,
  ratioLabel,
  onPick,
  onCreateName,
  onAdd,
  onAmount,
  onUnit,
  onMove,
  onRemove,
}: {
  measureMode: "standard" | "ratio";
  formula: FormulaRow[];
  registryIngredients: RegistryBundle["ingredients"];
  pick: string;
  createName: string;
  /** R1/P3 — family servings for the per-serving chip (standard mode) */
  servings?: number;
  /** R1/P3 — stored ratio label for the chip (ratio mode) */
  ratioLabel?: string | null;
  onPick: (value: string) => void;
  onCreateName: (value: string) => void;
  onAdd: () => void;
  onAmount: (ingredientId: string, value: string) => void;
  onUnit: (ingredientId: string, unit: string) => void;
  onMove: (ingredientId: string, dir: -1 | 1) => void;
  onRemove: (ingredientId: string) => void;
}) {
  const options = registryIngredients.filter(
    (i) => !formula.some((f) => f.ingredientId === i.id),
  );
  const pickedOption = options.find((o) => o.id === pick);
  // standard mode: Σ total weight via toGrams — only mass-convertible rows count
  const totalG =
    measureMode === "standard"
      ? formula.reduce((sum, f) => {
          const per = toGramsPer(f.unit ?? "g");
          return per !== null ? sum + f.bakersPct * per : sum;
        }, 0)
      : null;
  // R1/P3 — ratio mode: total parts across all rows
  const totalParts =
    measureMode === "ratio" ? formula.reduce((sum, f) => sum + f.bakersPct, 0) : null;

  return (
    <div className="space-y-2 border-2 border-line bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
          {measureMode === "standard" ? "flat rows · amount + unit" : "flat rows · parts"}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {totalG !== null && (
            <span className="border-2 border-ink bg-cream px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
              Σ {totalG.toFixed(0)} G
            </span>
          )}
          {totalG !== null && servings != null && servings > 0 && (
            <span className="border-2 border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
              ÷ {servings} serv → {(totalG / servings).toFixed(0)} G
            </span>
          )}
          {totalParts !== null && (
            <span className="border-2 border-ink bg-cream px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
              Σ {totalParts % 1 === 0 ? totalParts.toFixed(0) : totalParts.toFixed(1)} PARTS
            </span>
          )}
          {totalParts !== null && ratioLabel?.trim() && (
            <span dir="ltr" className="border-2 border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
              {ratioLabel.trim()}
            </span>
          )}
        </div>
      </div>
      {formula.length === 0 && (
        <p className="font-mono text-[10px] text-ink-soft">empty — add a row below</p>
      )}
      {formula.map((f, idx) => (
        <div key={f.ingredientId} className="flex items-center gap-2">
          <span dir="rtl" className="min-w-0 flex-1 truncate text-xs font-semibold">{f.ingredient?.nameFa}</span>
          <span className="hidden font-mono text-[10px] text-ink-soft sm:block">
            {f.ingredient?.nameEn}
          </span>
          <Input
            inputMode="decimal"
            aria-label={measureMode === "standard" ? `quantity for ${f.ingredient?.nameEn}` : `parts for ${f.ingredient?.nameEn}`}
            value={String(f.bakersPct)}
            onChange={(e) => onAmount(f.ingredientId, e.target.value)}
            className={cn(numCls, "w-20 px-2 text-right")}
          />
          {measureMode === "standard" ? (
            <Select
              value={f.unit ?? "g"}
              onValueChange={(v) => onUnit(f.ingredientId, v)}
            >
              <SelectTrigger aria-label={`unit for ${f.ingredient?.nameEn}`} className="h-9 w-28 border-2 border-ink bg-cream font-mono text-[11px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-52 border-2 border-ink font-mono text-[11px]">
                {UNIT_ENUM.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k} · {UNITS[k].fa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="border-2 border-line bg-cream px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-soft">part</span>
          )}
          <button
            type="button"
            aria-label={`move up ${f.ingredient?.nameEn}`}
            disabled={idx === 0}
            onClick={() => onMove(f.ingredientId, -1)}
            className="p-1 text-ink-soft hover:text-ink disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`move down ${f.ingredient?.nameEn}`}
            disabled={idx === formula.length - 1}
            onClick={() => onMove(f.ingredientId, 1)}
            className="p-1 text-ink-soft hover:text-ink disabled:opacity-30"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`remove ${f.ingredient?.nameEn}`}
            onClick={() => onRemove(f.ingredientId)}
            className="p-1 text-brand-deep hover:text-brand"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5 border-t-2 border-line pt-2">
        <Select value={pick} onValueChange={(v) => onPick(v)}>
          <SelectTrigger aria-label="add formula ingredient" className="h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]">
            <SelectValue placeholder="+ pick from registry…" />
          </SelectTrigger>
          <SelectContent className="max-h-52 border-2 border-ink font-mono text-[11px]">
            {options.length === 0 && (
              <p className="px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-ink-soft">
                nothing left in this group/world — toggle ALL WORLDS
              </p>
            )}
            {options.map((o) => (
              /* R2a visual row: bilingual name + type + worlds (textValue
                 keeps the CLOSED trigger clean — chips show when open) */
              <SelectItem key={o.id} value={o.id} textValue={`${o.nameEn} — ${o.nameFa}`}>
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate">{o.nameEn} · <span dir="rtl">{o.nameFa}</span></span>
                  <span className="shrink-0 border border-line bg-cream px-1 text-[8px] font-bold uppercase opacity-70">{o.type}</span>
                  {(o.verticalIds ?? []).slice(0, 4).map((v) => (
                    <span key={v} className="shrink-0 text-[8px] uppercase tracking-wide opacity-50">{v}</span>
                  ))}
                  {(o.verticalIds ?? []).length === 0 && (
                    <span className="shrink-0 text-[8px] uppercase tracking-wide text-brand-deep opacity-70">no world</span>
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!pickedOption && (
          <Input
            value={createName}
            onChange={(e) => onCreateName(e.target.value)}
            placeholder="…or new name (creates)"
            aria-label="new formula ingredient name"
            className="h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]"
          />
        )}
        <Button
          variant="outline"
          onClick={onAdd}
          className="min-h-[32px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm"
        >
          <Plus className="mr-0.5 inline h-3 w-3" /> add
        </Button>
      </div>
    </div>
  );
}

function AddDialog({
  open,
  onOpenChange,
  name,
  onNameChange,
  busy,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: { fa: string; en: string };
  onNameChange: (next: { fa: string; en: string }) => void;
  busy: boolean;
  onAdd: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New variation</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 font-mono text-xs">
              <Input dir="rtl" value={name.fa} onChange={(e) => onNameChange({ ...name, fa: e.target.value })} placeholder="نام فارسی" className="h-9 border-2 border-ink bg-cream text-right" />
              <Input value={name.en} onChange={(e) => onNameChange({ ...name, en: e.target.value })} placeholder="English name" className="h-9 border-2 border-ink bg-cream font-mono" />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onAdd();
            }}
            disabled={busy || (!name.fa.trim() && !name.en.trim())}
            className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Add draft variation"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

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

  /* R2a — vertical-aware PICKER. By default the add-dropdowns show ONLY this
     recipe's world (+ the "shared" sentinel rows); the ordering is the SAME
     pure relevance logic the admin ingredients page uses. The toggle is the
     honest escape hatch for a misclassified ingredient, never the default. */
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
      <div className="border-2 border-ink bg-surface p-6 text-center shadow-hard" dir="ltr">
        <p className="mb-3 font-mono text-xs text-ink-soft">No variations yet.</p>
        <Button onClick={() => setAddOpen(true)} className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface shadow-hard-sm">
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
  // UNIFIED QUANTITY MODEL — the live receipt stays baker's-% based:
  //  · bakers  → raw % values (bit-identical to the legacy behavior)
  //  · standard/ratio → quantity×unit projected to grams on a water basis,
  //    normalized against total flour mass → baker's % for the receipt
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
    const grams = selected.formula.map((f) =>
      quantityToGrams(f.bakersPct, f.unit ?? "g"),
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
  const flourSumOk = Math.abs(totals.flourPct - 100) < 0.01;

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
      if (!res.ok) throw new Error(String(res.status));
      onPatch(selected.id, { _formulaDirty: false } as Partial<Variation>);
      toast({ title: "Formula saved", description: `${selected.formula.length} rows · mode ${selected.measureMode} → PostgreSQL.` });
    } catch {
      toast({ title: "Formula save failed", variant: "destructive" });
    } finally {
      setBusy(null);
    }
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
      const res = await fetch("/api/admin/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: createName,
          nameEn: createName,
          type: group.types[0],
          waterFactor: groupKey === "liquids" ? 1.0 : 0.0,
          // R2a — a row created FOR this recipe joins THIS world immediately
          verticalIds: [verticalId],
        }),
      });
      if (res.status !== 201) {
        toast({ title: "Ingredient create failed", variant: "destructive" });
        return;
      }
      ingredient = (await res.json()) as RegistryBundle["ingredients"][number];
      toast({ title: `Ingredient created: ${ingredient.nameEn}` });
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
      const res = await fetch("/api/admin/ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: createName,
          nameEn: createName,
          type: "additive",
          waterFactor: 0.0,
          // R2a — created FOR this recipe → joins THIS world immediately
          verticalIds: [verticalId],
        }),
      });
      if (res.status !== 201) {
        toast({ title: "Ingredient create failed", variant: "destructive" });
        return;
      }
      ingredient = (await res.json()) as RegistryBundle["ingredients"][number];
      toast({ title: `Ingredient created: ${ingredient.nameEn}` });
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
    } finally {
      setBusy(null);
      setDeleteOpen(false);
    }
  }

  return (
    <div className="space-y-4" dir="ltr">
      <AddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        name={addName}
        onNameChange={setAddName}
        busy={busy === "addVariation"}
        onAdd={() => void addVariation()}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="max-w-sm border-2 border-ink bg-surface shadow-hard" dir="ltr">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">Delete variation?</AlertDialogTitle>
            <AlertDialogDescription className="font-mono text-xs leading-relaxed text-ink-soft">
              «{selected.nameEn}» + its formula rows and steps are removed (cascade).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-2 border-ink bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void deleteCurrent();
              }}
              className="border-2 border-ink bg-brand font-mono text-xs uppercase text-surface"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* variation selector + actions */}
      <div className="flex flex-wrap items-center gap-2 border-2 border-ink bg-surface p-3 shadow-hard">
        <div className="flex flex-wrap gap-1">
          {variations.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(v.id)}
              aria-pressed={v.id === selected.id}
              className={cn(
                "min-h-[34px] border-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider",
                v.id === selected.id ? "border-ink bg-ink text-cream" : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
              )}
            >
              {v.nameEn}
              {v._formulaDirty ? " •" : ""}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-1.5">
          <Button variant="outline" onClick={() => setAddOpen(true)} className="min-h-[34px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
            <Plus className="mr-0.5 inline h-3 w-3" /> add
          </Button>
          <Button variant="outline" onClick={() => void cloneCurrent()} disabled={busy === "clone"} className="min-h-[34px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase shadow-hard-sm">
            {busy === "clone" ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Copy className="mr-0.5 inline h-3 w-3" />} clone
          </Button>
          <Button variant="outline" onClick={() => setDeleteOpen(true)} className="min-h-[34px] border-2 border-brand-deep bg-cream px-2 font-mono text-[10px] font-bold uppercase text-brand-deep shadow-hard-sm">
            <Trash2 className="mr-0.5 inline h-3 w-3" /> delete
          </Button>
        </div>
      </div>

      {/* bakers keeps the 2-col live-math grid; standard/ratio go single-column */}
      <div className={cn("grid gap-4", selected.measureMode === "bakers" && "xl:grid-cols-[1fr_320px]")}>
        {/* ── left: builder groups ─────────────────────────── */}
        <div className="space-y-4">
          {/* identity + target */}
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
              <Label className={labelCls}>Slug (within /recipes/{"{recipe}"}/…)</Label>
              <Input value={selected.slug} onChange={(e) => onPatch(selected.id, { slug: e.target.value })} className="h-9 border-2 border-ink bg-cream font-mono text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>Source / منبع</Label>
              <Input value={selected.source} onChange={(e) => onPatch(selected.id, { source: e.target.value })} className="h-9 border-2 border-ink bg-cream text-sm" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className={labelCls}>TARGET · هدف</Label>
              <div className="flex flex-wrap items-center gap-2">
                <span className="border-2 border-ink bg-cream px-2 py-1 font-mono text-[10px] font-bold uppercase">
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
          <div className="border-2 border-ink bg-surface p-4 shadow-hard">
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
                <SelectTrigger aria-label="measure mode" className="h-9 w-44 border-2 border-ink bg-cream font-mono text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-2 border-ink font-mono text-[11px]">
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
                  className="h-9 w-44 border-2 border-ink bg-cream font-mono text-[11px]"
                />
              )}
              {selected.measureMode === "ratio" && (
                <span className="font-mono text-[10px] uppercase text-ink-soft">units locked to &quot;part&quot;</span>
              )}
            </div>
            {selected.measureMode !== "bakers" && (
              <p className="mt-2 font-mono text-[9px] leading-relaxed text-ink-soft">
                live summary + receipt project these quantities to baker&apos;s % on a water basis (1 ml ≈ 1 g · tsp 5 g · tbsp 15 g · cup 240 g).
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
                    showAllWorlds ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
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
                        "pressable-sm min-h-[32px] border-2 border-ink px-2 font-mono text-[10px] font-bold uppercase tracking-widest",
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
          <div className="grid gap-3 border-2 border-ink bg-surface p-4 shadow-hard sm:grid-cols-2">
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
          <div className="grid gap-3 border-2 border-ink bg-surface p-4 shadow-hard sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelCls}>TOPPING / GLAZE (FA)</Label>
              <Textarea
                dir="rtl"
                value={typeof selected.topping === "object" && selected.topping && "fa" in (selected.topping as Record<string, unknown>) ? String((selected.topping as Record<string, unknown>).fa ?? "") : ""}
                onChange={(e) => onPatch(selected.id, { topping: { ...(typeof selected.topping === "object" && selected.topping ? selected.topping : {}), fa: e.target.value } })}
                className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelCls}>TOPPING / GLAZE (EN)</Label>
              <Textarea
                value={typeof selected.topping === "object" && selected.topping && "en" in (selected.topping as Record<string, unknown>) ? String((selected.topping as Record<string, unknown>).en ?? "") : ""}
                onChange={(e) => onPatch(selected.id, { topping: { ...(typeof selected.topping === "object" && selected.topping ? selected.topping : {}), en: e.target.value } })}
                className="min-h-[70px] border-2 border-ink bg-cream text-sm"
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
                className="min-h-[70px] border-2 border-ink bg-cream text-right text-sm"
              />
            </div>
          </div>

          {/* explicit formula save */}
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
          <div className="space-y-2 border-2 border-ink bg-ink p-4 text-cream shadow-hard">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cream/60">live summary</h3>
            {/* D2 — the panel's contract, stated where the eye lands */}
            <p dir="rtl" className="font-mono text-[9px] uppercase tracking-wider text-cream/50">
              RECOMPUTES ON EVERY KEYSTROKE / محاسبه زنده
            </p>
            <div className="grid grid-cols-2 gap-2">
              {([
                ["flour Σ", `${totals.flourPct.toFixed(1)}%`, flourSumOk],
                ["hydration (water)", `${totals.waterHydrationPct.toFixed(1)}%`, true],
                ["hydration (total)", `${totals.totalHydrationPct.toFixed(1)}%`, true],
                ["salt", `${totals.saltPct.toFixed(2)}%`, totals.saltPct <= 3],
                ["dough Σ%", `${totals.totalDoughPct.toFixed(0)}%`, true],
                ["per piece", totals.perPieceG !== null ? `${totals.perPieceG.toFixed(0)}g` : "—", true],
              ] as const).map(([label, value, ok]) => (
                <div key={label} className={cn("border p-2", ok ? "border-cream/25" : "border-brand")}>
                  <p className="font-mono text-[9px] uppercase tracking-wider text-cream/50">{label}</p>
                  <p className="font-mono text-lg font-bold leading-tight">{value}</p>
                </div>
              ))}
            </div>
            <div className="border border-cream/25 p-2">
              <p className="font-mono text-[9px] uppercase tracking-wider text-cream/50">total dough</p>
              <p className="font-mono text-2xl font-bold">{totals.totalDoughG > 0 ? `${totals.totalDoughG.toFixed(0)} g` : "—"}</p>
              <p className="font-mono text-[9px] text-cream/50">
                total flour {totals.totalFlourG > 0 ? `${totals.totalFlourG.toFixed(0)} g` : "—"}
              </p>
            </div>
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
              {totals.receipt.length === 0 && (
                <li className="text-ink-soft">no rows yet</li>
              )}
            </ul>
            <p className="mt-2 font-mono text-[9px] leading-relaxed text-ink-soft">
              factors come from the ingredient registry (milk 0.87 · yogurt 0.85 · egg 0.75) — no hardcoded math in UI.
            </p>
          </div>
        </aside>
        )}
      </div>
    </div>
  );
}
