"use client";

import { useId } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { CATALOG_PAGE_SIZES, catalogPageNumbers } from "@/lib/catalog-pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type CatalogPaginationState = {
  page: number; pageCount: number; pageSize: number; total: number; start: number; end: number;
  pageHref: (page: number) => string;
  setPageSize: (size: number) => void;
};

export function CatalogPagination({ pagination, showPageSize = true }: { pagination: CatalogPaginationState; showPageSize?: boolean }) {
  const { isFa } = useLanguage();
  const id = useId();
  const number = (value: number) => value.toLocaleString(isFa ? "fa-IR" : "en-US");
  const { page, pageSize, pageCount, start, end, total, pageHref, setPageSize } = pagination;
  if (!showPageSize && pageCount <= 1) return null;
  const Previous = isFa ? ChevronRight : ChevronLeft;
  const Next = isFa ? ChevronLeft : ChevronRight;
  const buttonClass = "inline-flex min-h-10 min-w-10 items-center justify-center gap-1 border-2 border-ink bg-surface px-2 text-sm font-bold text-ink shadow-hard-sm transition-colors hover:bg-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep";
  return (
    <div dir={isFa ? "rtl" : "ltr"} className="my-5 flex min-w-0 flex-wrap items-center justify-between gap-4 border-y-2 border-line py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p role="status" aria-live="polite" aria-atomic="true" className="text-xs leading-6 text-ink-soft">
          {isFa ? `نمایش ${number(start)} تا ${number(end)} از ${number(total)}` : `Showing ${number(start)}–${number(end)} of ${number(total)}`}
        </p>
        {showPageSize && <div className="flex items-center gap-2">
          <label id={id} className="text-xs font-semibold text-ink-soft">{isFa ? "تعداد در هر صفحه" : "Per page"}</label>
          <Select dir={isFa ? "rtl" : "ltr"} value={String(pageSize)} onValueChange={(value) => setPageSize(Number(value))}>
            <SelectTrigger aria-labelledby={id} size="sm" className="min-w-20"><SelectValue>{number(pageSize)}</SelectValue></SelectTrigger>
            <SelectContent>{CATALOG_PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{number(size)}</SelectItem>)}</SelectContent>
          </Select>
        </div>}
      </div>
      {pageCount > 1 && <nav aria-label={isFa ? "صفحه‌بندی نتایج" : "Results pagination"} className="flex max-w-full flex-wrap items-center gap-2">
        {page > 1
          ? <Link className={buttonClass} href={pageHref(page - 1)} aria-label={isFa ? "صفحهٔ قبل" : "Previous page"}><Previous className="size-4" aria-hidden /></Link>
          : <span aria-disabled="true" className={cn(buttonClass, "pointer-events-none opacity-35 shadow-none")}><Previous className="size-4" aria-hidden /><span className="sr-only">{isFa ? "صفحهٔ قبل" : "Previous page"}</span></span>}
        {catalogPageNumbers(page, pageCount).map((value, index) => value === "gap"
          ? <span key={`gap-${index}`} aria-hidden className="px-1 text-ink-soft">…</span>
          : <Link key={value} href={pageHref(value)} aria-current={page === value ? "page" : undefined} aria-label={isFa ? `صفحهٔ ${number(value)}` : `Page ${value}`} className={cn(buttonClass, page === value && "bg-mustard")}>{number(value)}</Link>)}
        {page < pageCount
          ? <Link className={buttonClass} href={pageHref(page + 1)} aria-label={isFa ? "صفحهٔ بعد" : "Next page"}><Next className="size-4" aria-hidden /></Link>
          : <span aria-disabled="true" className={cn(buttonClass, "pointer-events-none opacity-35 shadow-none")}><Next className="size-4" aria-hidden /><span className="sr-only">{isFa ? "صفحهٔ بعد" : "Next page"}</span></span>}
      </nav>}
    </div>
  );
}
