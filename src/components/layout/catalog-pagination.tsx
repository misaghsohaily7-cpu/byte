"use client";

import { useId } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { CATALOG_PAGE_SIZES, catalogPageNumbers } from "@/lib/catalog-pagination";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type CatalogPaginationState = {
  page: number; pageCount: number; pageSize: number; total: number; start: number; end: number;
  pageHref: (page: number) => string;
  setPageSize: (size: number) => void;
};

export function CatalogPagination({ pagination, showPageSize = true, sticky = false }: { pagination: CatalogPaginationState; showPageSize?: boolean; sticky?: boolean }) {
  const { isFa } = useLanguage();
  const id = useId();
  const number = (value: number) => value.toLocaleString(isFa ? "fa-IR" : "en-US");
  const { page, pageSize, pageCount, start, end, total, pageHref, setPageSize } = pagination;
  if (!showPageSize && pageCount <= 1) return null;
  const Previous = isFa ? ChevronRight : ChevronLeft;
  const Next = isFa ? ChevronLeft : ChevronRight;
  const buttonClass = "size-10 px-2 text-xs font-bold sm:size-9";
  return (
    <div
      dir={isFa ? "rtl" : "ltr"}
      className={cn(
        "my-3 flex w-full min-w-0 flex-col items-stretch gap-2.5 rounded-base border-2 border-border bg-surface px-3 py-2 shadow-hard-xs sm:my-4 sm:gap-3 sm:px-3.5 sm:py-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4",
        sticky && "md:sticky md:top-[calc(var(--site-header-h)+0.5rem)] md:z-20",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" aria-live="polite" aria-atomic="true" className="font-body text-xs font-semibold tabular-nums leading-6 text-ink-soft">
          {isFa ? `نمایش ${number(start)} تا ${number(end)} از ${number(total)}` : `Showing ${number(start)}–${number(end)} of ${number(total)}`}
        </p>
        {showPageSize && (
          <div className="flex items-center gap-2">
            <label id={id} className="whitespace-nowrap font-body text-xs font-semibold text-ink-soft max-[380px]:sr-only">
              {isFa ? "تعداد در هر صفحه" : "Per page"}
            </label>
            <Select dir={isFa ? "rtl" : "ltr"} value={String(pageSize)} onValueChange={(value) => setPageSize(Number(value))}>
              <SelectTrigger aria-labelledby={id} className="h-9 min-w-[4.25rem] bg-cream font-body text-xs font-bold sm:h-9">
                <SelectValue>{number(pageSize)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CATALOG_PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>{number(size)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {pageCount > 1 && (
        <nav aria-label={isFa ? "صفحه‌بندی نتایج" : "Results pagination"} className="flex w-full max-w-full items-center justify-between gap-1.5 lg:w-auto lg:justify-start">
          {page > 1
            ? <Button asChild variant="outline" size="icon" className={cn(buttonClass, "bg-cream hover:bg-surface-dim")}><Link href={pageHref(page - 1)} aria-label={isFa ? "صفحهٔ قبل" : "Previous page"}><Previous className="size-4" aria-hidden /><span className="sr-only">{isFa ? "صفحهٔ قبل" : "Previous page"}</span></Link></Button>
            : <Button type="button" variant="outline" size="icon" disabled className={cn(buttonClass, "bg-cream opacity-35 shadow-none")}><Previous className="size-4" aria-hidden /><span className="sr-only">{isFa ? "صفحهٔ قبل" : "Previous page"}</span></Button>}
          {catalogPageNumbers(page, pageCount).map((value, index) => value === "gap"
            ? <span key={`gap-${index}`} aria-hidden className="hidden px-1 text-ink-soft lg:inline">…</span>
            : <Button
                key={value}
                asChild
                variant={page === value ? "mustard" : "outline"}
                size="icon"
                className={cn(buttonClass, "hidden lg:inline-flex", page !== value && "bg-cream hover:bg-surface-dim")}
              >
                <Link href={pageHref(value)} aria-current={page === value ? "page" : undefined} aria-label={isFa ? `صفحهٔ ${number(value)}` : `Page ${value}`}>{number(value)}</Link>
              </Button>)}
          <span className="inline-flex min-h-9 items-center rounded-base border border-line bg-cream px-2.5 font-body text-xs font-bold whitespace-nowrap text-ink lg:hidden">
            {isFa ? `صفحه ${number(page)} از ${number(pageCount)}` : `${number(page)} of ${number(pageCount)}`}
          </span>
          {page < pageCount
            ? <Button asChild variant="outline" size="icon" className={cn(buttonClass, "bg-cream hover:bg-surface-dim")}><Link href={pageHref(page + 1)} aria-label={isFa ? "صفحهٔ بعد" : "Next page"}><Next className="size-4" aria-hidden /><span className="sr-only">{isFa ? "صفحهٔ بعد" : "Next page"}</span></Link></Button>
            : <Button type="button" variant="outline" size="icon" disabled className={cn(buttonClass, "bg-cream opacity-35 shadow-none")}><Next className="size-4" aria-hidden /><span className="sr-only">{isFa ? "صفحهٔ بعد" : "Next page"}</span></Button>}
        </nav>
      )}
    </div>
  );
}
