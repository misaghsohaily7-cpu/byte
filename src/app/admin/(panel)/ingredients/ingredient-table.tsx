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
  allVisibleSelected: boolean;
  onToggleAllVisible: () => void;
  onToggleSelected: (id: string) => void;
  onEdit: (row: IngredientRow) => void;
  onDelete: (row: IngredientRow) => void;
  onClearFilters: () => void;
}) {
  return (
    <div className="surface-raised">
      <ul className="hidden" aria-label="Ingredient registry">
        {loading && <li className="p-5 text-center"><LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-label="Loading ingredients" /></li>}
        {!loading && visibleRows.length === 0 && <li className="p-5 text-center text-xs text-ink-soft">{totalRows === 0 ? "empty registry" : "no ingredients match the active filters"}{totalRows > 0 && <button type="button" onClick={onClearFilters} className="mt-2 block w-full border-2 border-ink bg-cream px-2 py-1 font-mono text-[10px] font-bold uppercase">clear filters</button>}</li>}
        {visibleRows.map((g) => (
          <li key={g.id} className={cn("border-2 border-ink bg-surface p-3 shadow-hard-sm", selected.has(g.id) && "outline outline-2 outline-brand")}>
            <div className="flex items-start gap-3">
              <input type="checkbox" aria-label={`Select ${g.id}`} checked={selected.has(g.id)} onChange={() => onToggleSelected(g.id)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-brand)]" />
              <div className="min-w-0 flex-1">
                <span dir="rtl" className="block break-words text-sm font-semibold">{g.nameFa}</span>
                <span className="block break-words font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {g.verticalIds.map((vid) => <span key={vid} className={cn("border px-1 font-mono text-[8px] font-bold uppercase tracking-wider", vertical === vid ? "border-ink bg-ink text-cream" : "border-line bg-cream text-ink-soft")}>{vid}</span>)}
                  {g.verticalIds.length === 0 && <span className="font-mono text-[8px] uppercase text-brand-deep">no world — invisible to vertical pickers</span>}
                </span>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-2 text-xs">
              <div><dt className="text-[10px] text-ink-soft">Calories / 100 g</dt><dd className="font-mono font-semibold">{g.caloriesPer100g == null ? "—" : `${g.caloriesPer100g.toLocaleString(undefined, { maximumFractionDigits: 1 })} kcal`}</dd></div>
              <div><dt className="text-[10px] text-ink-soft">Type · Unit</dt><dd className="break-words font-mono">{g.type} · {g.unit ?? "missing"}</dd></div>
              <div><dt className="text-[10px] text-ink-soft">Used in</dt><dd className="font-mono">{String(g.usageCount).padStart(2, "0")} rows</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2">
              <Button variant="outline" onClick={() => onEdit(g)} className="min-h-[34px] flex-1 border-2 border-ink bg-cream px-2 font-mono text-[10px] font-bold uppercase">edit</Button>
              <Button variant="outline" onClick={() => onDelete(g)} disabled={g.usageCount > 0} aria-label={g.usageCount > 0 ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe rows` : `Delete ${g.nameEn || g.nameFa}`} className={`min-h-[34px] flex-1 border-2 px-2 font-mono text-[10px] font-bold uppercase ${g.usageCount > 0 ? "cursor-not-allowed border-ink-soft bg-cream text-ink-soft opacity-60 shadow-none" : "border-brand-deep bg-surface text-brand-deep"}`}>delete</Button>
            </div>
          </li>
        ))}
      </ul>
      <table className="w-full table-fixed border-collapse text-sm">
          <colgroup><col className="w-[8%] sm:w-[4%]" /><col className="w-[47%] sm:w-[29%]" /><col className="w-[22%] sm:w-[14%]" /><col className="hidden sm:table-column sm:w-[12%]" /><col className="hidden sm:table-column sm:w-[10%]" /><col className="hidden sm:table-column sm:w-[13%]" /><col className="w-[23%] sm:w-[18%]" /></colgroup>
          <caption className="sr-only">Ingredient registry</caption>
          <thead>
            <tr className="border-b-2 border-ink bg-surface-dim text-left">
              <th scope="col" className="w-8 px-1 py-2 sm:px-3 sm:py-2.5">
                <input
                  type="checkbox"
                  aria-label="Select all visible ingredients"
                  checked={allVisibleSelected}
                  onChange={onToggleAllVisible}
                  className="h-4 w-4 accent-[var(--color-brand)]"
                />
              </th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Ingredient</th>
              <th scope="col" className="px-1 py-2 font-mono text-[7px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]"><span className="sm:hidden">kcal</span><span className="hidden sm:inline">Calories / 100 g</span></th>
              <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Type</th>
              <th scope="col" className="hidden px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
              <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Used in</th>
              <th scope="col" className="px-1 py-2 font-mono text-[7px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="px-4 py-6 text-center"><LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-hidden /></td></tr>}
            {!loading && visibleRows.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center">
                <Shapes className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
                <p className="font-mono text-xs text-ink-soft">
                  {totalRows === 0 ? "empty registry" : "no ingredients match the active filters"}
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
                <td className="w-8 px-1 py-2 align-top sm:px-3 sm:py-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Select ${g.id}`}
                    checked={selected.has(g.id)}
                    onChange={() => onToggleSelected(g.id)}
                    className="h-4 w-4 accent-[var(--color-brand)]"
                  />
                </td>
                <td className="break-words px-1 py-2 sm:px-3 sm:py-2.5">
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
                  <span className="mt-1 block break-words font-mono text-[8px] text-ink-soft sm:hidden">
                    {g.type} · {g.unit ?? "missing"} · {String(g.usageCount).padStart(2, "0")} rows
                  </span>
                </td>
                <td className="whitespace-nowrap px-1 py-2 font-mono text-[9px] font-semibold tabular-nums sm:px-4 sm:py-2.5 sm:text-xs">
                  {g.caloriesPer100g == null ? (
                    <span title="Calories per 100 g are unknown" className="text-ink-soft/55">—</span>
                  ) : (
                    <span title={`${g.caloriesPer100g.toLocaleString(undefined, { maximumFractionDigits: 1 })} kcal per 100 g`}>
                      {g.caloriesPer100g.toLocaleString(undefined, { maximumFractionDigits: 1 })} kcal
                    </span>
                  )}
                </td>
                <td className="hidden px-4 py-2.5 sm:table-cell">
                  <span className={cn("border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest", g.type === "flour" ? "border-crust bg-crust/10 text-crust" : g.type === "water" ? "border-leaf-deep bg-leaf/10 text-leaf-deep" : "border-ink bg-surface-dim text-ink-soft")}>
                    {g.type}
                  </span>
                </td>
                <td className="hidden break-words px-3 py-2.5 font-mono text-xs sm:table-cell">
                  {g.unit ?? <span className="font-bold text-brand-deep">missing</span>}
                </td>
                <td className="hidden px-4 py-2.5 font-mono text-xs sm:table-cell">{String(g.usageCount).padStart(2, "0")} rows</td>
                <td className="px-1 py-2 sm:px-2 sm:py-2.5">
                  <div className="grid grid-cols-1 gap-1 sm:flex sm:gap-1">
                    <Button variant="outline" onClick={() => onEdit(g)} className="min-h-6 border-2 border-ink bg-cream px-1 font-mono text-[8px] font-bold uppercase sm:min-h-[30px] sm:px-2 sm:text-[10px]">edit</Button>
                    <Button
                      variant="outline"
                      onClick={() => onDelete(g)}
                      disabled={g.usageCount > 0}
                      aria-label={g.usageCount > 0
                        ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe row${g.usageCount === 1 ? "" : "s"}`
                        : `Delete ${g.nameEn || g.nameFa}`}
                      title={g.usageCount > 0
                        ? `Used in ${g.usageCount} recipe row${g.usageCount === 1 ? "" : "s"}; remove it from those recipes first`
                        : "Delete ingredient"}
                      className={`min-h-6 border-2 px-1 font-mono text-[8px] font-bold uppercase sm:min-h-[30px] sm:px-2 sm:text-[10px] ${g.usageCount > 0
                        ? "cursor-not-allowed border-ink-soft bg-cream text-ink-soft opacity-60 shadow-none hover:bg-cream hover:text-ink-soft"
                        : "border-brand-deep bg-surface text-brand-deep hover:bg-brand-deep hover:text-surface"}`}
                    >
                      delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
    </div>
  );
}
