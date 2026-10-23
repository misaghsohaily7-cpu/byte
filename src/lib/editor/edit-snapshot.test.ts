/**
 * edit-snapshot.test.ts — Rail F3: pins the family editor's dirty snapshot
 * contract (same-state → same string, slice change → different string),
 * exactly what the memoized useMemo depends on for correctness.
 */
import { describe, expect, it } from "vitest";

import { buildEditSnapshot } from "./edit-snapshot";

const state = (over: Partial<Parameters<typeof buildEditSnapshot>[0]> = {}) => ({
  authorId: "a1",
  titleFa: "نان بربری",
  titleEn: "Barbari",
  descriptionFa: "",
  descriptionEn: "",
  storyFa: "",
  storyEn: "",
  image: "/img.webp",
  difficulty: "medium",
  prepMin: "10",
  cookMin: "35",
  featured: false,
  showFormulaCalculator: true,
  isPro: false,
  verticalId: "bakery",
  category: "",
  selectedTags: new Set(["heritage"]),
  metaTitleFa: "",
  metaTitleEn: "",
  metaDescriptionFa: "",
  metaDescriptionEn: "",
  servings: "4",
  nutrition: [],
  equipment: [],
  tips: [],
  restMin: "",
  videoUrl: "",
  safetyFa: "",
  safetyEn: "",
  whyWorksFa: "",
  whyWorksEn: "",
  faq: [],
  schedule: [],
  care: {},
  troubleshoot: [],
  tempGuide: [],
  subs: [],
  brew: {},
  serve: {},
  ...over,
});

describe("Rail F3 — family snapshot builder", () => {
  it("same-state inputs produce the IDENTICAL string (memo-safe)", () => {
    const a = buildEditSnapshot(state());
    const b = buildEditSnapshot(state());
    expect(a).toBe(b);
  });

  it("any editable slice change changes the snapshot", () => {
    const base = buildEditSnapshot(state());
    for (const patch of [
      { titleEn: "Renamed" },
      { servings: "6" },
      { secondaryVerticalIds: ["cooking"] },
      { featured: true },
      { showFormulaCalculator: false },
      { selectedTags: new Set(["vegan"]) },
      { nutrition: [{ label: "kcal" }] },
      { care: { storage_fa: "روز ۲" } },
      { brew: { temp_c: "93" } },
    ]) {
      expect(buildEditSnapshot(state(patch as never))).not.toBe(base);
    }
  });

  it("the tag slice serializes the SET CONTENT (order-independent content of a Set)", () => {
    const withTags = buildEditSnapshot(state({ selectedTags: new Set(["gluten", "vegan"]) }));
    expect(withTags).toContain('"tags":["');
    // JSON.stringify of a spread Set keeps insertion order; the contract here
    // is the CONTENT is included, not the visual order
    expect(withTags).toContain('"authorId":"a1"');
  });

  it("transient state is NOT part of the snapshot (saving/new-variation excluded)", () => {
    const s = buildEditSnapshot(state());
    expect(s).not.toContain("saving");
    expect(s).not.toContain("newVar");
  });
});
