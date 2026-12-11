"use client";

/**
 * ingredient-table.tsx — R2a component (split from ingredients-client.tsx,
 * Rail 10): the REGISTRY table. Presentational; rows/selection/filters are
 * parent state. Selection checkboxes feed the UI4 bulk bar.
 */
import { LoaderCircle, Shapes } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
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
  onMerge,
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
  onMerge?: (row: IngredientRow) => void;
  onClearFilters: () => void;
}) {
  const { dir, isFa, text, num } = useAdminLang();
  return (
    <Surface variant="raised" dir={dir} className="overflow-hidden" data-number-locale={isFa ? undefined : "latin"}>
      <ul className="space-y-2 p-3 md:hidden" aria-label={text("فهرست مواد اولیه", "Ingredient registry")}>
        {loading && (
          <li className="p-5 text-center">
            <LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-label={text("در حال بارگذاری", "Loading ingredients")} />
          </li>
        )}
        {!loading && visibleRows.length === 0 && (
          <li>
            <AdminEmptyState
              icon={<Shapes className="mx-auto h-6 w-6 text-ink-soft" aria-hidden />}
              message={totalRows === 0 ? text("فهرست مواد خالی است", "empty registry") : text("ماده‌ای با این فیلتر پیدا نشد", "no ingredients match the active filters")}
              action={
                totalRows > 0 ? (
                  <Button type="button" variant="outline" size="xs" onClick={onClearFilters} className="font-body font-bold">
                    {text("پاک کردن فیلترها", "clear filters")}
                  </Button>
                ) : undefined
              }
            />
          </li>
        )}
        {visibleRows.map((g) => (
          <li key={g.id}>
            <Surface
              variant="flat"
              className={cn("p-3", selected.has(g.id) && "border-brand bg-brand/5")}
            >
              <div className="flex items-start gap-3">
                <Checkbox
                  aria-label={`Select ${g.id}`}
                  checked={selected.has(g.id)}
                  onCheckedChange={() => onToggleSelected(g.id)}
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <span dir="rtl" className="block break-words text-sm font-semibold">{g.nameFa}</span>
                  <span dir="ltr" className="block break-words font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {g.verticalIds.map((vid) => (
                      <Badge key={vid} variant={vertical === vid ? "solidBrand" : "muted"} size="xs" className="font-mono text-[9px] uppercase tracking-wider">
                        {vid}
                      </Badge>
                    ))}
                    {g.verticalIds.length === 0 && (
                      <span className="font-body text-[10px] text-brand-deep">{text("بدون دنیا — پنهان در انتخاب‌گرها", "no world — invisible to vertical pickers")}</span>
                    )}
                  </span>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-2 text-xs">
                <div><dt className="text-[10px] text-ink-soft">{text("کالری / ۱۰۰ گرم", "Calories / 100 g")}</dt><dd className="font-mono font-semibold">{g.caloriesPer100g == null ? "—" : `${g.caloriesPer100g.toLocaleString(undefined, { maximumFractionDigits: 1 })} kcal`}</dd></div>
                <div><dt className="text-[10px] text-ink-soft">{text("نوع · واحد", "Type · Unit")}</dt><dd className="break-words font-mono">{g.type} · {g.unit ?? text("نامشخص", "missing")}</dd></div>
                <div><dt className="text-[10px] text-ink-soft">{text("تعداد مصرف", "Used in")}</dt><dd className="font-mono">{num(String(g.usageCount).padStart(2, "0"))} {text("ردیف", "rows")}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2">
                <Button variant="outline" size="xs" onClick={() => onEdit(g)} className="flex-1 font-body font-bold">{text("ویرایش", "edit")}</Button>
                {onMerge && (
                  <Button variant="outline" size="xs" onClick={() => onMerge(g)} className="flex-1 font-body font-bold">{text("ادغام", "merge")}</Button>
                )}
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => onDelete(g)}
                  disabled={g.usageCount > 0}
                  aria-label={g.usageCount > 0 ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe rows` : `Delete ${g.nameEn || g.nameFa}`}
                  className={cn(
                    "flex-1 font-body font-bold",
                    g.usageCount > 0
                      ? "opacity-60 shadow-none"
                      : "border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface",
                  )}
                >
                  {text("حذف", "delete")}
                </Button>
              </div>
            </Surface>
          </li>
        ))}
      </ul>
      <Table variant="admin" framed={false} containerClassName="hidden md:block" className="table-fixed">
        <colgroup><col className="w-[4%]" /><col className="w-[29%]" /><col className="w-[14%]" /><col className="w-[12%]" /><col className="w-[10%]" /><col className="w-[13%]" /><col className="w-[18%]" /></colgroup>
        <caption className="sr-only">{text("فهرست مواد اولیه", "Ingredient registry")}</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8 px-3">
              <Checkbox
                aria-label="Select all visible ingredients"
                checked={allVisibleSelected}
                onCheckedChange={() => onToggleAllVisible()}
              />
            </TableHead>
            <TableHead>{text("ماده اولیه", "Ingredient")}</TableHead>
            <TableHead>{text("کالری / ۱۰۰ گرم", "Calories / 100 g")}</TableHead>
            <TableHead>{text("نوع", "Type")}</TableHead>
            <TableHead>{text("واحد", "Unit")}</TableHead>
            <TableHead>{text("تعداد مصرف", "Used in")}</TableHead>
            <TableHead className="text-end">{text("عملیات", "Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={7} className="px-4 py-6 text-center">
                <LoaderCircle className="mx-auto h-4 w-4 animate-spin text-ink-soft" aria-hidden />
              </TableCell>
            </TableRow>
          )}
          {!loading && visibleRows.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="px-4 py-6 text-center">
                <AdminEmptyState
                  icon={<Shapes className="mx-auto h-6 w-6 text-ink-soft" aria-hidden />}
                  message={totalRows === 0 ? text("فهرست مواد خالی است", "empty registry") : text("ماده‌ای با این فیلتر پیدا نشد", "no ingredients match the active filters")}
                  action={
                    totalRows > 0 ? (
                      <Button type="button" variant="outline" size="xs" onClick={onClearFilters} className="font-body font-bold">
                        {text("پاک کردن فیلترها", "clear filters")}
                      </Button>
                    ) : undefined
                  }
                  className="border-0 bg-transparent shadow-none"
                />
              </TableCell>
            </TableRow>
          )}
          {visibleRows.map((g) => (
            <TableRow key={g.id} className={cn(selected.has(g.id) && "bg-brand/5")}>
              <TableCell className="w-8 px-3 align-top">
                <Checkbox
                  aria-label={`Select ${g.id}`}
                  checked={selected.has(g.id)}
                  onCheckedChange={() => onToggleSelected(g.id)}
                  className="mt-0.5"
                />
              </TableCell>
              <TableCell className="break-words">
                <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                <span dir="ltr" className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                <span className="mt-0.5 flex flex-wrap gap-1">
                  {g.verticalIds.map((vid) => (
                    <Badge key={vid} variant={vertical === vid ? "solidBrand" : "muted"} size="xs" className="font-mono text-[9px] uppercase tracking-wider">
                      {vid}
                    </Badge>
                  ))}
                  {g.verticalIds.length === 0 && <span className="font-body text-[10px] text-brand-deep">{text("بدون دنیا", "no world — invisible to vertical pickers")}</span>}
                </span>
              </TableCell>
              <TableCell className="whitespace-nowrap font-mono text-xs font-semibold tabular-nums">
                {g.caloriesPer100g == null ? (
                  <span title="Calories per 100 g are unknown" className="text-ink-soft/55">—</span>
                ) : (
                  <span title={`${g.caloriesPer100g.toLocaleString(undefined, { maximumFractionDigits: 1 })} kcal per 100 g`}>
                    {g.caloriesPer100g.toLocaleString(undefined, { maximumFractionDigits: 1 })} kcal
                  </span>
                )}
              </TableCell>
              <TableCell>
                <Badge
                  variant={g.type === "flour" ? "mustard" : g.type === "water" ? "success" : "muted"}
                  size="xs"
                  className="font-mono uppercase tracking-widest"
                >
                  {g.type}
                </Badge>
              </TableCell>
              <TableCell className="break-words font-mono text-xs">
                {g.unit ?? <span className="font-bold text-brand-deep">{text("نامشخص", "missing")}</span>}
              </TableCell>
              <TableCell className="font-mono text-xs">{num(String(g.usageCount).padStart(2, "0"))} {text("ردیف", "rows")}</TableCell>
              <TableCell className="text-end">
                <div className="inline-flex flex-wrap justify-end gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => onEdit(g)} className="font-body font-bold">{text("ویرایش", "edit")}</Button>
                  {onMerge && (
                    <Button variant="outline" size="xs" onClick={() => onMerge(g)} className="font-body font-bold">{text("ادغام", "merge")}</Button>
                  )}
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => onDelete(g)}
                    disabled={g.usageCount > 0}
                    aria-label={g.usageCount > 0
                      ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe row${g.usageCount === 1 ? "" : "s"}`
                      : `Delete ${g.nameEn || g.nameFa}`}
                    title={g.usageCount > 0
                      ? `Used in ${g.usageCount} recipe row${g.usageCount === 1 ? "" : "s"}; remove it from those recipes first`
                      : "Delete ingredient"}
                    className={cn(
                      "font-body font-bold",
                      g.usageCount > 0
                        ? "cursor-not-allowed opacity-60 shadow-none"
                        : "border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface",
                    )}
                  >
                    {text("حذف", "delete")}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Surface>
  );
}
