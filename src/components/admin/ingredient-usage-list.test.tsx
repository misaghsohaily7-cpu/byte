/**
 * ingredient-usage-list.test.tsx — Rail E7 (SSR): the drill-down list states
 * (badges/links/counts/draft/empty/loading/heavy-cap) and the compact
 * confirmation preview (top-3 + "…and N more"). No jsdom: renderToString,
 * normalizing React's `<!-- -->` text-split comments.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  IngredientUsageList,
  UsagePreview,
  USAGE_PAGE_SIZE,
  recipeEditorHref,
  usagePreview,
} from "./ingredient-usage-list";
import type { IngredientUsageItem } from "@/lib/repositories/taxonomy";

const text = (html: string) => html.replace(/<!-- -->/g, "");

const item = (over: Partial<IngredientUsageItem> = {}): IngredientUsageItem => ({
  recipeId: over.recipeId ?? "rec1",
  recipeSlug: over.recipeSlug ?? "rec-1",
  recipeTitleFa: over.recipeTitleFa ?? "نان تست",
  recipeTitleEn: over.recipeTitleEn ?? "Test Bread",
  vertical: over.vertical ?? "bakery",
  verticalColor: over.verticalColor ?? "mustard",
  variationCount: over.variationCount ?? 1,
  isPublished: over.isPublished ?? true,
});

describe("Rail E7 — IngredientUsageList (SSR)", () => {
  it("6. renders vertical badge, editor link, and variation count", () => {
    const html = text(renderToString(<IngredientUsageList items={[item({ variationCount: 2 })]} />));
    expect(html).toContain("bakery");
    expect(html).toContain(recipeEditorHref("rec1"));
    expect(html).toContain("/admin/recipes/rec1/edit");
    expect(html).toContain("2 variations");
    expect(html).toContain("نان تست");
  });

  it("7. singular variation count reads “1 variation”", () => {
    const html = text(renderToString(<IngredientUsageList items={[item({ variationCount: 1 })]} />));
    expect(html).toContain("1 variation");
    expect(html).not.toContain("1 variations");
  });

  it("8. an unpublished recipe carries a draft badge", () => {
    const html = renderToString(<IngredientUsageList items={[item({ isPublished: false })]} />);
    expect(html.toLowerCase()).toContain("draft");
  });

  it("9. empty usage renders “Not used in any recipes”", () => {
    const html = renderToString(<IngredientUsageList items={[]} />);
    expect(html).toContain("Not used in any recipes");
  });

  it("10. loading renders the fetch indicator, not a list", () => {
    const html = text(renderToString(<IngredientUsageList items={[]} loading />));
    expect(html).toContain("checking usage…");
    expect(html).toContain("animate-spin");
    expect(html).not.toContain("Not used in any recipes");
  });

  it("caps heavy usage at USAGE_PAGE_SIZE with a show-more toggle", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      item({ recipeId: `r${i}`, recipeTitleFa: `دستور ${i}` }),
    );
    const html = text(renderToString(<IngredientUsageList items={many} />));
    expect(html).toContain(`دستور ${USAGE_PAGE_SIZE - 1}`);
    expect(html).not.toContain(`دستور ${USAGE_PAGE_SIZE}`); // hidden until expanded
    expect(html).toContain("show 2 more");
  });
});

describe("Rail E7 — confirmation preview (top 3)", () => {
  it("11. shows the first three names + “...and N more”", () => {
    const items = ["الف", "ب", "پ", "ت", "ث"].map((recipeTitleFa, i) =>
      item({ recipeId: `r${i}`, recipeTitleFa }),
    );
    const html = text(renderToString(<UsagePreview items={items} />));
    expect(html).toContain("الف");
    expect(html).toContain("ب");
    expect(html).toContain("پ");
    expect(html).not.toContain("ت"); // 4th is withheld
    expect(html).toContain("…and 2 more");
  });

  it("12. renders nothing when no names are available (caller keeps the count)", () => {
    expect(renderToString(<UsagePreview items={[]} />)).toBe("");
    expect(renderToString(<UsagePreview items={[]} loading />)).toContain("checking impact");
  });

  it("usagePreview returns the names/more/hasNames contract", () => {
    const items = [item({ recipeId: "a" }), item({ recipeId: "b" })];
    const preview = usagePreview(items, 1);
    expect(preview.names).toHaveLength(1);
    expect(preview.more).toBe(1);
    expect(preview.hasNames).toBe(true);
    expect(usagePreview([]).hasNames).toBe(false);
  });
});
