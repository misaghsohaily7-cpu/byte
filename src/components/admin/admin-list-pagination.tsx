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
    <nav aria-label="List pagination" className={`flex flex-wrap items-center justify-between gap-3 border-y-2 border-line py-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-soft" dir="ltr">
        <span aria-live="polite">Showing {start}–{end} of {total}</span>
        <label className="flex items-center gap-2">
          <span>Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-9 min-w-[4.5rem] border-2 border-ink bg-surface px-2 font-mono text-xs font-bold text-ink shadow-hard-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {ADMIN_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>

      {pages > 1 && (
        <div className="flex items-center gap-2" dir="ltr">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="min-h-[36px] surface-raised-sm px-3 font-mono text-[10px] font-bold uppercase">
            ← Prev
          </Button>
          <span className="min-w-[4rem] text-center font-mono text-[11px] text-ink-soft" aria-live="polite">{page} / {pages}</span>
          <Button type="button" variant="outline" disabled={page >= pages} onClick={() => onPageChange(page + 1)} className="min-h-[36px] surface-raised-sm px-3 font-mono text-[10px] font-bold uppercase">
            Next →
          </Button>
        </div>
      )}
    </nav>
  );
}
