export const CATALOG_PAGE_SIZES = [6, 12, 24, 48] as const;
export const DEFAULT_CATALOG_PAGE_SIZE = 12;

export function catalogPageHref(pathname: string, search: string, page: number, pageSize: number) {
  const params = new URLSearchParams(search);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  if (pageSize !== DEFAULT_CATALOG_PAGE_SIZE) params.set("pageSize", String(pageSize));
  else params.delete("pageSize");
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ""}#catalog-results`;
}

export function paginateCatalog<T>(items: readonly T[], pageParam?: string | null, sizeParam?: string | null) {
  const requestedSize = Number(sizeParam);
  const pageSize = CATALOG_PAGE_SIZES.find((size) => size === requestedSize) ?? DEFAULT_CATALOG_PAGE_SIZE;
  const requestedPage = Number(pageParam);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1;
  const offset = (page - 1) * pageSize;
  return { page, pageSize, pageCount, total: items.length, start: items.length ? offset + 1 : 0, end: Math.min(offset + pageSize, items.length), items: items.slice(offset, offset + pageSize) };
}

export function catalogPageNumbers(page: number, pageCount: number): (number | "gap")[] {
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  return pages.flatMap((n, index) => index && n - pages[index - 1] > 1 ? ["gap" as const, n] : [n]);
}
