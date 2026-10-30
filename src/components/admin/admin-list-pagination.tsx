"use client";

import { Button } from "@/components/ui/button";

export const ADMIN_PAGE_SIZES = [10, 20, 50] as const;

export function sliceAdminPage<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

/** Shared page-size and navigation control for admin tables and long lists. */
export function AdminListPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  className = "",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  className?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <nav aria-label="List pagination" className={`admin-list-pagination flex flex-col gap-3 border-y-2 border-line bg-surface px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] text-ink-soft" dir="ltr">
        <span aria-live="polite" className="font-semibold text-ink">Showing <strong>{start}–{end}</strong> of <strong>{total}</strong></span>
        <label className="flex items-center gap-2">
          <span className="font-semibold text-ink-soft">Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-10 min-w-[4.5rem] border-2 border-ink bg-surface px-2 font-mono text-xs font-bold text-ink shadow-hard-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {ADMIN_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>

      {pages > 1 && (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex" dir="ltr">
          <Button type="button" variant="outline" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="min-h-11 w-full px-3 font-mono text-[10px] font-bold uppercase tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-auto">
            <span aria-hidden="true">←</span> Prev
          </Button>
          <span className="min-w-[4.5rem] border-2 border-line bg-surface-dim px-3 py-2 text-center font-mono text-[11px] font-bold tabular-nums text-ink" aria-live="polite" aria-label={`Page ${page} of ${pages}`}>{page} / {pages}</span>
          <Button type="button" variant={page >= pages ? "outline" : "mustard"} aria-label="Next page" disabled={page >= pages} onClick={() => onPageChange(page + 1)} className="min-h-11 w-full px-3 font-mono text-[10px] font-bold uppercase tracking-wider focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-auto">
            Next <span aria-hidden="true">→</span>
          </Button>
        </div>
      )}
    </nav>
  );
}
