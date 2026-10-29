"use client";

/**
 * formula-table.tsx — the legacy bakery builder's formula surface (split
 * from bread-builder.tsx, Rail 11): GroupBlock (the seven bread groups with
 * the baker's-% column) and FlatFormulaRows (the UNIFIED QUANTITY MODEL's
 * flat repeater for standard/ratio modes). Presentational — formula state,
 * row ops, and the create-on-type round-trip live in the shell.
 *
 * TASK 1 FIX (input reset bug) — GroupBlock + FlatFormulaRows stay at module
 * scope: a stable component identity across renders keeps the focused input
 * mounted (typing must never remount, wipe, or lose focus).
 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  SELECTABLE_UNIT_KEYS,
  UNIT_ENUM,
  UNITS,
  type MeasureMode,
} from "@/lib/units";
import { kitchenSummary } from "@/lib/admin/builder-formula";

import {
  GROUPS,
  numCls,
  type FormulaRow,
  type RegistryBundle,
} from "./bread-builder-shared";

export function GroupBlock({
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
            className="registry-write-only h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]"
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
 */
export function FlatFormulaRows({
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
  // Standard mode: Σ weight uses ingredient facts; unknown bridges stay out.
  const massSummary = measureMode === "standard"
    ? kitchenSummary(formula.map((f) => ({
        amount: f.bakersPct,
        unit: f.unit ?? "g",
        densityGperMl: f.ingredient?.densityGperMl,
        cupWeightG: f.ingredient?.cupWeightG,
        pieceWeightG: f.ingredient?.pieceWeightG,
      })))
    : null;
  const totalG = massSummary?.totalG ?? null;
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
              Σ {massSummary?.approximate ? "≈ " : ""}{totalG.toFixed(0)} G
            </span>
          )}
          {totalG !== null && servings != null && servings > 0 && (
            <span className="border-2 border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-soft">
              ÷ {servings} serv → {massSummary?.approximate ? "≈ " : ""}{(totalG / servings).toFixed(0)} G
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
      {(massSummary?.unresolved ?? 0) > 0 && (
        <p role="note" className="border-s-2 border-brand px-2 py-1 font-mono text-[9px] text-ink-soft">
          {massSummary?.unresolved} row(s) excluded from Σ weight: missing verified density or portion weight.
        </p>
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
            className="registry-write-only h-8 w-44 border-2 border-ink bg-cream font-mono text-[11px]"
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
