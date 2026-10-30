/**
 * preview-access.test.ts — Rail E8: the draft-preview authorization matrix,
 * path helpers, and the pure draft/published merge. (The DB-backed preview
 * projection is exercised live; the transport + UI halves are pinned below.)
 */
import { describe, expect, it } from "vitest";

import {
  isPreviewPath,
  previewAccessDecision,
  previewRecipeHref,
  previewVariationHref,
} from "@/lib/editor/preview-access";
import { mergePreviewRecipes } from "@/data";

type R = { slug: string; title: string };
const asFamilies = (rows: R[]) => rows as never;

describe("Rail E8 — previewAccessDecision", () => {
  it("Test 2: no session → login redirect path", () => {
    expect(previewAccessDecision(null)).toBe("login");
    expect(previewAccessDecision(undefined)).toBe("login");
  });

  it("Test 3: an authenticated viewer/user role → forbidden", () => {
    expect(previewAccessDecision("user")).toBe("forbidden");
    expect(previewAccessDecision("viewer")).toBe("forbidden");
  });

  it("eligible panel and creator roles may continue to the ownership guard", () => {
    expect(previewAccessDecision("admin")).toBe("allow");
    expect(previewAccessDecision("editor")).toBe("allow");
    expect(previewAccessDecision("staff")).toBe("allow");
    expect(previewAccessDecision("user", true)).toBe("allow");
    expect(previewAccessDecision("user", false)).toBe("forbidden");
    expect(previewAccessDecision("influencer")).toBe("allow");
  });
});

describe("Rail E8 — preview paths", () => {
  it("hrefs encode slug + variation", () => {
    expect(previewRecipeHref("barbari-bread")).toBe("/preview/recipes/barbari-bread");
    expect(previewVariationHref("barbari", "classic")).toBe("/preview/recipes/barbari/classic");
  });

  it("isPreviewPath matches the preview namespace only", () => {
    expect(isPreviewPath("/preview")).toBe(true);
    expect(isPreviewPath("/preview/recipes/x")).toBe(true);
    expect(isPreviewPath("/recipes/x")).toBe(false);
    expect(isPreviewPath("/previewing")).toBe(false);
  });
});

describe("Rail E8 — mergePreviewRecipes (Test 4: draft wins over its published twin)", () => {
  it("replaces a same-slug published row with the DRAFT", () => {
    const published = asFamilies([
      { slug: "barbari", title: "published barbari" },
      { slug: "other", title: "other" },
    ]);
    const draft = asFamilies([{ slug: "barbari", title: "DRAFT barbari" }])[0];
    const merged = mergePreviewRecipes(published, draft) as unknown as R[];
    expect(merged).toHaveLength(2);
    expect(merged.find((r) => r.slug === "barbari")?.title).toBe("DRAFT barbari");
    expect(merged.find((r) => r.slug === "other")?.title).toBe("other");
  });

  it("appends a NET-NEW draft (never published) at the end", () => {
    const published = asFamilies([{ slug: "other", title: "other" }]);
    const draft = asFamilies([{ slug: "brand-new", title: "new" }])[0];
    const merged = mergePreviewRecipes(published, draft) as unknown as R[];
    expect(merged.map((r) => r.slug)).toEqual(["other", "brand-new"]);
  });

  it("does not mutate the input published array", () => {
    const published = asFamilies([{ slug: "a", title: "a" }]);
    const draft = asFamilies([{ slug: "a", title: "draft" }])[0];
    mergePreviewRecipes(published, draft);
    expect((published as unknown as R[])[0].title).toBe("a");
  });
});
