import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CatalogPagination } from "./catalog-pagination";

const { language } = vi.hoisted(() => ({ language: { isFa: true } }));
vi.mock("@/context/language-context", () => ({ useLanguage: () => language }));

const pagination = { page: 2, pageSize: 12, pageCount: 4, start: 13, end: 24, total: 40, pageHref: (page: number) => `/recipes?page=${page}#catalog-results`, setPageSize: vi.fn() };

describe("catalog paging controls", () => {
  it("renders localized RTL page tabs, count and the common page-size selector", () => {
    language.isFa = true;
    const html = renderToString(<CatalogPagination pagination={pagination} />);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("نمایش ۱۳ تا ۲۴ از ۴۰");
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('href="/recipes?page=3#catalog-results"');
    expect(html).toContain("تعداد در هر صفحه");
  });
  it("uses English labels and LTR direction in English", () => {
    language.isFa = false;
    const html = renderToString(<CatalogPagination pagination={pagination} />);
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("Showing 13–24 of 40");
    expect(html).toContain("Per page");
  });
  it("disables the unavailable previous page and omits redundant bottom controls", () => {
    const html = renderToString(<CatalogPagination pagination={{ ...pagination, page: 1, pageCount: 1 }} />);
    expect(html).not.toContain('aria-label="Results pagination"');
    expect(renderToString(<CatalogPagination pagination={{ ...pagination, pageCount: 1 }} showPageSize={false} />)).toBe("");
  });
  it("can render inline without bleed or overlay z-30 by default, and uses calibrated md:z-20 when sticky", () => {
    const inlineHtml = renderToString(<CatalogPagination pagination={pagination} />);
    expect(inlineHtml).not.toContain("catalog-pagination-bleed");
    expect(inlineHtml).not.toContain(" sticky ");
    expect(inlineHtml).not.toContain("md:z-30");
    expect(inlineHtml).toContain('aria-label="Results pagination"');

    const stickyHtml = renderToString(<CatalogPagination pagination={pagination} sticky />);
    expect(stickyHtml).toContain("md:sticky");
    expect(stickyHtml).toContain("md:z-20");
    expect(stickyHtml).not.toContain("catalog-pagination-bleed");
  });
});
