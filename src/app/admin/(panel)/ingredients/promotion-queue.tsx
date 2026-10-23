"use client";

/**
 * promotion-queue.tsx — UI2 component (split from ingredients-client.tsx,
 * Rail 10): the PROMOTION QUEUE table. Presentational; the sandbox FILTER
 * (needsMapping) is applied by the parent. A sandbox row was created
 * on-type in a builder with no vertical — invisible to every picker until
 * promoted. PROMOTE opens the shared ingredient dialog; DELETE goes through
 * the same confirmation the registry table uses (server blocks in-use rows).
 */
import { Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";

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
      <div className="max-h-[34rem] overflow-y-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Sandbox promotion queue</caption>
          <thead>
            <tr className="sticky top-0 border-b-2 border-ink bg-surface-dim text-left">
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Ingredient</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Type</th>
              <th scope="col" className="hidden px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest sm:table-cell">Unit</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Used in</th>
              <th scope="col" className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-widest">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.id} className="border-b border-line last:border-b-0 hover:bg-cream/60">
                <td className="px-4 py-2.5">
                  <span dir="rtl" className="text-sm font-semibold">{g.nameFa}</span>
                  <span className="block font-mono text-[10px] text-ink-soft">{g.nameEn}</span>
                </td>
                <td className="px-4 py-2.5">
                  <span className="border-2 border-ink bg-surface-dim px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
                    {g.type}
                  </span>
                </td>
                <td className="hidden px-4 py-2.5 font-mono text-xs text-ink-soft sm:table-cell">{g.unit ?? "—"}</td>
                <td className="px-4 py-2.5 font-mono text-xs">
                  {g.usageCount > 0 ? `${String(g.usageCount).padStart(2, "0")} rows` : "—"}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      onClick={() => onPromote(g)}
                      disabled={busy === "edit"}
                      className="min-h-[30px] border-2 border-brand-deep bg-brand-deep px-2 font-mono text-[10px] font-bold uppercase text-surface hover:bg-brand-deep"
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
                      className={`min-h-[30px] border-2 px-2 font-mono text-[10px] font-bold uppercase ${g.usageCount > 0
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
      </div>
    </div>
  );
}
