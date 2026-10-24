import { describe, expect, it } from "vitest";
import { catalogPageHref, catalogPageNumbers, paginateCatalog } from "./catalog-pagination";

const items = Array.from({ length: 100 }, (_, index) => index + 1);

describe("catalog pagination", () => {
  it("defaults to twelve items and slices after the full filtered/sorted list", () => {
    const first = paginateCatalog(items);
    const second = paginateCatalog(items, "2");
    expect(first).toMatchObject({ page: 1, pageSize: 12, pageCount: 9, total: 100, start: 1, end: 12 });
    expect(second.items).toEqual(items.slice(12, 24));
    expect(first.items.filter((item) => second.items.includes(item))).toEqual([]);
  });
  it("supports smaller pages and a partial final page", () => {
    expect(paginateCatalog(items, "17", "6")).toMatchObject({ start: 97, end: 100, items: [97, 98, 99, 100] });
  });
  it("clamps a stale page after the result set gets smaller", () => {
    expect(paginateCatalog(items.slice(0, 8), "9", "6")).toMatchObject({ page: 2, pageCount: 2, items: [7, 8] });
  });
  it("rejects unsafe and unsupported URL input", () => {
    for (const page of ["-1", "0", "1.5", "NaN", "Infinity", "9007199254740993"]) {
      expect(paginateCatalog(items, page, "100000")).toMatchObject({ page: 1, pageSize: 12 });
    }
  });
  it("does not invent an item range or an empty extra page", () => {
    expect(paginateCatalog([], "2")).toMatchObject({ page: 1, pageCount: 1, start: 0, end: 0, total: 0 });
    expect(paginateCatalog(items.slice(0, 24), "2")).toMatchObject({ page: 2, pageCount: 2, end: 24 });
  });
  it("preserves repeated filters when navigating or resizing pages", () => {
    const href = catalogPageHref("/recipes", "tag=vegan&tag=quick&vertical=cooking&sort=calories&page=4&pageSize=24", 1, 6);
    const url = new URL(href, "https://byte.food");
    expect(url.searchParams.getAll("tag")).toEqual(["vegan", "quick"]);
    expect(url.searchParams.get("vertical")).toBe("cooking");
    expect(url.searchParams.get("sort")).toBe("calories");
    expect(url.searchParams.has("page")).toBe(false);
    expect(url.searchParams.get("pageSize")).toBe("6");
    expect(url.hash).toBe("#catalog-results");
    expect(catalogPageHref("/log", "page=3&pageSize=24", 1, 12)).toBe("/log#catalog-results");
  });
  it("keeps numbered tabs short and includes both boundaries", () => {
    expect(catalogPageNumbers(50, 100)).toEqual([1, "gap", 49, 50, 51, "gap", 100]);
    expect(catalogPageNumbers(1, 2)).toEqual([1, 2]);
  });
});
