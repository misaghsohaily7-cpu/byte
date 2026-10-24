"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { catalogPageHref, paginateCatalog } from "@/lib/catalog-pagination";

export function useCatalogPagination<T>(items: readonly T[]) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const result = paginateCatalog(items, searchParams.get("page"), searchParams.get("pageSize"));

  function pageHref(page: number, pageSize: number = result.pageSize) {
    return catalogPageHref(pathname, searchParams.toString(), page, pageSize);
  }

  return { ...result, pageHref, setPageSize: (size: number) => router.push(pageHref(1, size)) };
}
