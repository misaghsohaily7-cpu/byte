"use client";

/**
 * promotion-queue.tsx — UI2 component (split from ingredients-client.tsx,
 * Rail 10): the PROMOTION QUEUE table. Presentational; the sandbox FILTER
 * (needsMapping) is applied by the parent. A sandbox row was created
 * on-type in a builder with no vertical — invisible to every picker until
 * promoted. PROMOTE opens the shared ingredient dialog; DELETE goes through
 * the same confirmation the registry table uses (server blocks in-use rows).
 */
import { useState } from "react";
import { Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

import type { IngredientRow } from "./ingredient-shared";

export function PromotionQueue({
  rows,
  onPromote,
  onDelete,
  busy,
}: {
  rows: IngredientRow[];
  onPromote: (row: IngredientRow) => void;
  onDelete: (row: IngredientRow) => void;
  busy: string | null;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
  if (rows.length === 0) {
    return (
      <div className="border-2 border-dashed border-line bg-surface p-8 text-center">
        <Shapes className="mx-auto mb-2 h-6 w-6 text-ink-soft" aria-hidden />
        <p className="font-mono text-xs text-ink-soft">
          No sandbox ingredients · <span dir="rtl">هیچ ماده سندباکس وجود ندارد</span>
        </p>
        <p className="mt-1 font-mono text-[10px] text-ink-soft/70">
          rows typed into a builder with no world land here · صف پس از تایپ در سازنده
        </p>
      </div>
    );
  }
  return (
    <div className="border-2 border-brand-deep bg-surface shadow-hard">
      <div className="border-b-2 border-brand-deep bg-brand/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
        {rows.length} sandbox ingredient{rows.length === 1 ? "" : "s"} ·{" "}
        <span dir="rtl">{rows.length} ماده سندباکس</span> — no world, invisible to pickers
      </div>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} className="px-3" />
      <ul className="hidden" aria-label="Sandbox promotion queue">
        {sliceAdminPage(rows, safePage, pageSize).map((g) => (
          <li key={g.id} className="border-2 border-ink bg-surface p-3 shadow-hard-sm">
            <div dir="rtl" className="break-words text-sm font-semibold">{g.nameFa}</div>
            <div className="break-words font-mono text-[10px] text-ink-soft">{g.nameEn}</div>
            <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-2 text-xs">
              <div><dt className="text-[10px] text-ink-soft">Type · Unit</dt><dd className="break-words font-mono">{g.type} · {g.unit ?? "—"}</dd></div>
              <div><dt className="text-[10px] text-ink-soft">Used in</dt><dd className="font-mono">{g.usageCount > 0 ? `${String(g.usageCount).padStart(2, "0")} rows` : "—"}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2">
              <Button variant="outline" onClick={() => onPromote(g)} disabled={busy === "edit"} className="min-h-[34px] flex-1 border-2 border-brand-deep bg-brand-deep px-2 font-mono text-[10px] font-bold uppercase text-surface">Promote · <span dir="rtl">ارتقا</span></Button>
              <Button variant="outline" onClick={() => onDelete(g)} disabled={busy === "delete" || g.usageCount > 0} aria-label={g.usageCount > 0 ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe rows` : `Delete ${g.nameEn || g.nameFa}`} className="min-h-[34px] flex-1 border-2 border-brand-deep bg-surface px-2 font-mono text-[10px] font-bold uppercase text-brand-deep">Delete · <span dir="rtl">حذف</span></Button>
            </div>
          </li>
        ))}
      </ul>
      <table className="w-full table-fixed border-collapse text-sm">
          <colgroup><col className="w-[55%] sm:w-[36%]" /><col className="hidden sm:table-column sm:w-[15%]" /><col className="hidden sm:table-column sm:w-[12%]" /><col className="w-[20%] sm:w-[12%]" /><col className="w-[25%] sm:w-[25%]" /></colgroup>
          <caption className="sr-only">Sandbox promotion queue</caption>
          <thead>
            <tr className="border-b-2 border-ink bg-surface-dim text-left">
              <th scope="col" className="px-1 py-2 font-mono text-[8px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Ingredient</th>
              <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Type</th>
              <th scope="col" className="hidden px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
              <th scope="col" className="px-1 py-2 font-mono text-[7px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Used in</th>
              <th scope="col" className="px-1 py-2 font-mono text-[8px] font-bold uppercase tracking-widest sm:px-4 sm:py-2.5 sm:text-[10px]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sliceAdminPage(rows, safePage, pageSize).map((g) => (
              <tr key={g.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                <td className="break-words px-1 py-2 sm:px-3 sm:py-2.5">
                  <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                  <span className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                  <span className="mt-1 block font-mono text-[8px] text-ink-soft sm:hidden">{g.type} · {g.unit ?? "—"}</span>
                </td>
                <td className="hidden px-4 py-2.5 sm:table-cell">
                  <span className="border-2 border-ink bg-surface-dim px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                    {g.type}
                  </span>
                </td>
                <td className="hidden px-3 py-2.5 font-mono text-xs text-ink-soft sm:table-cell">{g.unit ?? "—"}</td>
                <td className="px-1 py-2 font-mono text-[8px] sm:px-4 sm:py-2.5 sm:text-xs">
                  {g.usageCount > 0 ? `${String(g.usageCount).padStart(2, "0")} rows` : "—"}
                </td>
                <td className="px-1 py-2 sm:px-4 sm:py-2.5">
                  <div className="grid grid-cols-1 gap-1 sm:flex sm:gap-1">
                    <Button
                      variant="outline"
                      onClick={() => onPromote(g)}
                      disabled={busy === "edit"}
                      className="min-h-6 border-2 border-brand-deep bg-brand-deep px-1 font-mono text-[8px] font-bold uppercase text-surface hover:bg-brand-deep sm:min-h-[30px] sm:px-2 sm:text-[10px]"
                    >
                      Promote · <span dir="rtl">ارتقا</span>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => onDelete(g)}
                      disabled={busy === "delete" || g.usageCount > 0}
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
                      Delete · <span dir="rtl">حذف</span>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} className="px-3" />
    </div>
  );
}
