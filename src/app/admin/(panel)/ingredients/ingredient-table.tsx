"use client";

/**
 * ingredient-table.tsx — R2a component (split from ingredients-client.tsx,
 * Rail 10): the REGISTRY table. Presentational; rows/selection/filters are
 * parent state. Selection checkboxes feed the UI4 bulk bar.
 */
import { LoaderCircle, Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { IngredientRow } from "./ingredient-shared";

export function IngredientTable({
  visibleRows,
  totalRows,
  loading,
  selected,
  vertical,
  tagFilter,
  allVisibleSelected,
  onToggleAllVisible,
  onToggleSelected,
  onEdit,
  onDelete,
  onClearFilters,
}: {
  visibleRows: IngredientRow[];
  totalRows: number;
  loading: boolean;
  selected: Set<string>;
  /** active vertical filter (highlights the row's world chips) */
  vertical: string;
  tagFilter: string;
  allVisibleSelected: boolean;
  onToggleAllVisible: () => void;
  onToggleSelected: (id: string) => void;
  onEdit: (row: IngredientRow) => void;
  onDelete: (row: IngredientRow) => void;
  onClearFilters: () => void;
}) {
  return (
    <div className="border-2 border-ink bg-surface shadow-hard">
      <div className="max-h-[34rem] overflow-y-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Ingredient registry</caption>
          <thead>
            <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
              <th scope="col" className="w-8 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Select all visible ingredients"
                  checked={allVisibleSelected}
                  onChange={onToggleAllVisible}
                  className="h-4 w-4 accent-[var(--color-brand)]"
                />
              </th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Ingredient</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Type</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Water factor</th>
              <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="px-4 py-6 text-center"><LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-hidden /></td></tr>}
            {!loading && visibleRows.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center">
                <Shapes className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                <p className="font-mono text-xs text-ink-soft">
                  {totalRows === 0
                    ? "empty registry"
                    : `no ingredients match ${vertical !== "all" ? `world «${vertical}»` : ""}${tagFilter ? ` + tag «${tagFilter}»` : ""}`}
                </p>
                {totalRows > 0 && (
                  <button type="button" onClick={onClearFilters} className="mt-2 border-2 border-ink bg-cream px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                    clear filters
                  </button>
                )}
              </td></tr>
            )}
            {visibleRows.map((g) => (
              <tr key={g.id} className={cn("border-b border-line last:border-b-0 hover:bg-cream/60", selected.has(g.id) && "bg-brand/5")}>
                <td className="w-8 px-3 py-2.5 align-top">
                  <input
                    type="checkbox"
                    aria-label={`Select ${g.id}`}
                    checked={selected.has(g.id)}
                    onChange={() => onToggleSelected(g.id)}
                    className="h-4 w-4 accent-[var(--color-brand)]"
                  />
                </td>
                <td className="px-4 py-2.5">
                  <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                  <span className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                  {/* R2a — worlds at a glance (also what the picker filters on) */}
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {g.verticalIds.map((vid) => (
                      <span key={vid} className={cn("border px-1 font-mono text-[8px] font-bold uppercase tracking-wider", vertical === vid ? "border-ink bg-ink text-cream" : "border-line bg-cream text-ink-soft")}>
                        {vid}
                      </span>
                    ))}
                    {g.verticalIds.length === 0 && <span className="font-mono text-[8px] uppercase text-brand-deep">no world — invisible to vertical pickers</span>}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <span className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", g.type === "flour" ? "border-crust bg-crust/10 text-crust" : g.type === "water" ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-ink bg-surface-dim text-ink-soft")}>
                    {g.type}
                  </span>
                </td>
                <td className="px-4 py-2.5 font-mono text-sm">{g.waterFactor.toFixed(2)}</td>
                <td className="hidden px-4 py-2.5 font-mono text-xs text-ink-soft sm:table-cell">{g.unit ?? "—"}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{String(g.usageCount).padStart(2, "0")} rows</td>
                <td className="px-4 py-2.5">
                  <div className="flex gap-1">
                    <Button variant="outline" onClick={() => onEdit(g)} className="min-h-[30px] border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase">edit</Button>
                    <Button variant="outline" onClick={() => onDelete(g)} className={cn("min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase", g.usageCount > 0 ? "border-brand-deep text-brand-deep" : "border-ink text-ink-soft")}>delete</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
