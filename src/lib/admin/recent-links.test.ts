/**
 * recent-links.test.ts — Rail E9 Win 1: dashboard recent rows deep-link to the
 * item editor (not the list) for all three content kinds.
 */
import { describe, expect, it } from "vitest";

import { recentEditHref, recentListSegment } from "./recent-links";

describe("Rail E9 Win 1 — recent-edit deep links", () => {
  it("1. a recent recipe links to /admin/recipes/<slug>/edit", () => {
    expect(recentEditHref("recipe", "kabab-koobideh")).toBe(
      "/admin/recipes/kabab-koobideh/edit",
    );
  });

  it("2. a recent article links to /admin/articles/<slug>/edit", () => {
    expect(recentEditHref("article", "history-of-bread")).toBe(
      "/admin/articles/history-of-bread/edit",
    );
  });

  it("3. a recent product links to /admin/products/<slug>/edit", () => {
    expect(recentEditHref("product", "byte-tote-bag")).toBe(
      "/admin/products/byte-tote-bag/edit",
    );
  });

  it("segment mapping covers all kinds (and never pluralizes article wrongly)", () => {
    expect(recentListSegment("recipe")).toBe("recipes");
    expect(recentListSegment("article")).toBe("articles");
    expect(recentListSegment("product")).toBe("products");
  });
});
