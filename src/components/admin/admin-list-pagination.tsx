"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { cn } from "@/lib/utils";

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
  const { dir, isFa, text, num } = useAdminLang();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <Surface asChild variant="flat">
      <nav
        aria-label={text("صفحه‌بندی فهرست", "List pagination")}
        dir={dir}
        data-number-locale={isFa ? undefined : "latin"}
        className={cn(
          "admin-list-pagination flex flex-col gap-3 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4",
          className,
        )}
      >
        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 text-ink-soft", isFa ? "font-body text-xs" : "font-mono text-[11px]")}>
          <span aria-live="polite" className="font-semibold tabular-nums text-ink">
            {isFa ? (
              <>
                نمایش <strong>{num(start)}–{num(end)}</strong> از <strong>{num(total)}</strong>
              </>
            ) : (
              <>
                Showing <strong>{start}–{end}</strong> of <strong>{total}</strong>
              </>
            )}
          </span>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-ink-soft">{text("تعداد در صفحه", "Rows per page")}</span>
            <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))}>
              <SelectTrigger
                aria-label={text("تعداد در صفحه", "Rows per page")}
                size="sm"
                className="w-[4.75rem] font-mono text-xs font-bold tabular-nums"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ADMIN_PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)} className="font-mono text-xs font-bold tabular-nums">
                    {num(size)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {pages > 1 && (
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={text("صفحه قبلی", "Previous page")}
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="w-full sm:w-auto"
            >
              {isFa ? "← قبلی" : "← Prev"}
            </Button>
            <Badge
              variant="muted"
              size="default"
              className="min-w-[4.5rem] justify-center font-bold tabular-nums text-ink"
              aria-live="polite"
              aria-label={text(`صفحه ${page} از ${pages}`, `Page ${page} of ${pages}`)}
            >
              {num(page)} / {num(pages)}
            </Badge>
            <Button
              type="button"
              variant={page >= pages ? "outline" : "mustard"}
              size="sm"
              aria-label={text("صفحه بعدی", "Next page")}
              disabled={page >= pages}
              onClick={() => onPageChange(page + 1)}
              className="w-full sm:w-auto"
            >
              {isFa ? "بعدی →" : "Next →"}
            </Button>
          </div>
        )}
      </nav>
    </Surface>
  );
}
