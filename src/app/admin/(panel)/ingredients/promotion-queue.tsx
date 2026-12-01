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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { AdminEmptyState } from "@/components/admin/admin-ui";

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
  const pageRows = sliceAdminPage(rows, safePage, pageSize);

  if (rows.length === 0) {
    return (
      <AdminEmptyState
        icon={<Shapes className="mx-auto h-6 w-6 text-ink-soft" aria-hidden />}
        message={
          <div className="space-y-1">
            <p className="font-mono text-xs text-ink-soft">
              No sandbox ingredients · <span dir="rtl">هیچ ماده سندباکس وجود ندارد</span>
            </p>
            <p className="font-mono text-[10px] text-ink-soft/70">
              rows typed into a builder with no world land here · صف پس از تایپ در سازنده
            </p>
          </div>
        }
      />
    );
  }
  return (
    <Surface variant="raised" className="overflow-hidden border-brand-deep" data-number-locale="latin">
      <div className="border-b-2 border-brand-deep bg-brand/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
        {rows.length} sandbox ingredient{rows.length === 1 ? "" : "s"} ·{" "}
        <span dir="rtl">{rows.length} ماده سندباکس</span> — no world, invisible to pickers
      </div>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} className="px-3" />
      <ul className="space-y-2 p-3 md:hidden" aria-label="Sandbox promotion queue">
        {pageRows.map((g) => (
          <li key={g.id}>
            <Surface variant="flat" className="p-3">
              <div dir="rtl" className="break-words text-sm font-semibold">{g.nameFa}</div>
              <div className="break-words font-mono text-[10px] text-ink-soft">{g.nameEn}</div>
              <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-2 text-xs">
                <div><dt className="text-[10px] text-ink-soft">Type · Unit</dt><dd className="break-words font-mono">{g.type} · {g.unit ?? "—"}</dd></div>
                <div><dt className="text-[10px] text-ink-soft">Used in</dt><dd className="font-mono">{g.usageCount > 0 ? `${String(g.usageCount).padStart(2, "0")} rows` : "—"}</dd></div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2">
                <Button size="xs" onClick={() => onPromote(g)} disabled={busy === "edit"} className="flex-1 font-mono uppercase">
                  Promote · <span dir="rtl">ارتقا</span>
                </Button>
                <Button
                  variant={g.usageCount > 0 ? "outline" : "destructive"}
                  size="xs"
                  onClick={() => onDelete(g)}
                  disabled={busy === "delete" || g.usageCount > 0}
                  aria-label={g.usageCount > 0 ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe rows` : `Delete ${g.nameEn || g.nameFa}`}
                  className="flex-1 font-mono uppercase"
                >
                  Delete · <span dir="rtl">حذف</span>
                </Button>
              </div>
            </Surface>
          </li>
        ))}
      </ul>
      <Table variant="admin" framed={false} containerClassName="hidden md:block" className="table-fixed">
        <colgroup><col className="w-[36%]" /><col className="w-[15%]" /><col className="w-[12%]" /><col className="w-[12%]" /><col className="w-[25%]" /></colgroup>
        <caption className="sr-only">Sandbox promotion queue</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Ingredient</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Used in</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageRows.map((g) => (
            <TableRow key={g.id}>
              <TableCell className="break-words">
                <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                <span className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
              </TableCell>
              <TableCell>
                <Badge variant="muted" size="xs" className="font-mono uppercase">{g.type}</Badge>
              </TableCell>
              <TableCell className="font-mono text-xs text-ink-soft">{g.unit ?? "—"}</TableCell>
              <TableCell className="font-mono text-xs">
                {g.usageCount > 0 ? `${String(g.usageCount).padStart(2, "0")} rows` : "—"}
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex flex-wrap justify-end gap-1.5">
                  <Button
                    size="xs"
                    onClick={() => onPromote(g)}
                    disabled={busy === "edit"}
                    className="font-mono uppercase"
                  >
                    Promote · <span dir="rtl">ارتقا</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => onDelete(g)}
                    disabled={busy === "delete" || g.usageCount > 0}
                    aria-label={g.usageCount > 0
                      ? `Cannot delete ${g.nameEn || g.nameFa}: used in ${g.usageCount} recipe row${g.usageCount === 1 ? "" : "s"}`
                      : `Delete ${g.nameEn || g.nameFa}`}
                    title={g.usageCount > 0
                      ? `Used in ${g.usageCount} recipe row${g.usageCount === 1 ? "" : "s"}; remove it from those recipes first`
                      : "Delete ingredient"}
                    className={g.usageCount > 0
                      ? "font-mono uppercase opacity-60 shadow-none"
                      : "border-brand-deep font-mono uppercase text-brand-deep hover:bg-brand-deep hover:text-surface"}
                  >
                    Delete · <span dir="rtl">حذف</span>
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} className="px-3" />
    </Surface>
  );
}
