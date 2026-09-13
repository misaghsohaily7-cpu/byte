import { describe, expect, it } from "vitest";
import {
  DENSITY_MAX,
  IngredientOntologySchema,
  VerticalSubtitleSchema,
  firstField,
  pruneDefaultGroups,
  projectIngredientOntology,
  projectVerticalSubtitle,
} from "./ingredient";

describe("IngredientOntologySchema — foodonId (G9 optional)", () => {
  it("accepts the exact FOODON:####### (7 digits) shape, null, and absence", () => {
    expect(IngredientOntologySchema.safeParse({ foodonId: "FOODON:0003443" }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({ foodonId: "FOODON:0000000" }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({ foodonId: null }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({}).success).toBe(true);
  });

  it("rejects wrong prefixes and wrong digit counts", () => {
    expect(IngredientOntologySchema.safeParse({ foodonId: "FOODON:123456" }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ foodonId: "FOODON:00000000" }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ foodonId: "FOODAN:0000000" }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ foodonId: "0003443" }).success).toBe(false);
  });
});

describe("IngredientOntologySchema — gtin", () => {
  it("accepts 8–14 digit strings", () => {
    expect(IngredientOntologySchema.safeParse({ gtin: "12345678" }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({ gtin: "12345678901234" }).success).toBe(true);
  });

  it("rejects 7 or 15 digits and any non-digit", () => {
    expect(IngredientOntologySchema.safeParse({ gtin: "1234567" }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ gtin: "123456789012345" }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ gtin: "1234567a" }).success).toBe(false);
  });
});

describe("IngredientOntologySchema — densityGperMl", () => {
  it("accepts realistic liquid densities and null/absence", () => {
    expect(IngredientOntologySchema.safeParse({ densityGperMl: 1.0 }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({ densityGperMl: 1.42 }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({ densityGperMl: null }).success).toBe(true);
  });

  it("rejects zero, negative, and absurd values (> DENSITY_MAX)", () => {
    expect(IngredientOntologySchema.safeParse({ densityGperMl: 0 }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ densityGperMl: -1 }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ densityGperMl: DENSITY_MAX + 1 }).success).toBe(false);
  });
});

describe("IngredientOntologySchema — defaultGroupJson + refs", () => {
  it("accepts a vertical→group string record", () => {
    expect(
      IngredientOntologySchema.safeParse({ defaultGroupJson: { bakery: "FLOURS", cooking: "BASE" } })
        .success,
    ).toBe(true);
  });

  it("rejects non-string values inside the record", () => {
    expect(IngredientOntologySchema.safeParse({ defaultGroupJson: { bakery: 7 } }).success).toBe(false);
  });

  it("verticalIds/allergenTagSlugs accept string arrays and reject scalars", () => {
    expect(IngredientOntologySchema.safeParse({ verticalIds: ["bakery", "cooking"] }).success).toBe(true);
    expect(IngredientOntologySchema.safeParse({ verticalIds: "bakery" }).success).toBe(false);
    expect(IngredientOntologySchema.safeParse({ allergenTagSlugs: ["gluten"] }).success).toBe(true);
  });
});

describe("VerticalSubtitleSchema", () => {
  it("accepts a ≤160 bilingual pair and null (clear)", () => {
    expect(VerticalSubtitleSchema.safeParse({ subtitleFa: "میدان نانوایی", subtitleEn: "The bread square" }).success).toBe(true);
    expect(VerticalSubtitleSchema.safeParse({ subtitleFa: null }).success).toBe(true);
  });

  it("rejects over-cap strings", () => {
    expect(VerticalSubtitleSchema.safeParse({ subtitleEn: "x".repeat(161) }).success).toBe(false);
  });
});

describe("firstField (route error shape helper)", () => {
  it("names the first violated field", () => {
    const bad = IngredientOntologySchema.safeParse({ gtin: "abc" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(firstField(bad.error)).toBe("gtin");
  });
});

describe("pruneDefaultGroups (G10 — vocabulary, never free text)", () => {
  const VOCAB = {
    bakery: ["FLOURS", "LIQUIDS", "LEAVENING", "SALT", "FATS", "SWEETENERS", "ADD-INS"],
    cooking: ["BASE", "ADD-INS", "SERVE"],
  };

  it("keeps only known verticals with in-vocabulary tokens", () => {
    expect(
      pruneDefaultGroups({ bakery: "FLOURS", cooking: "BASE", coffee: "FLOURS" }, VOCAB),
    ).toEqual({ bakery: "FLOURS", cooking: "BASE" });
  });

  it("normalizes case/whitespace and drops garbage values", () => {
    expect(pruneDefaultGroups({ bakery: " flours ", cooking: "nonsense" }, VOCAB)).toEqual({
      bakery: "FLOURS",
    });
  });

  it("returns {} for non-object input (corrupt stored blob)", () => {
    expect(pruneDefaultGroups("[not,an,object]", VOCAB)).toEqual({});
    expect(pruneDefaultGroups(null, VOCAB)).toEqual({});
  });
});

describe("projectIngredientOntology (admin flight resolver)", () => {
  it("carries verticals AND only allergen-group tags", () => {
    const projected = projectIngredientOntology({
      verticals: [{ id: "cooking" }, { id: "bakery" }],
      tags: [
        { slug: "gluten", group: "allergen" },
        { slug: "vegan", group: "dietary" },
        { slug: "romantic", group: null },
      ],
    });
    expect(projected.verticalIds).toEqual(["bakery", "cooking"]);
    expect(projected.allergenTagSlugs).toEqual(["gluten"]);
  });

  it("empty relations project to empty arrays", () => {
    expect(projectIngredientOntology({ verticals: [], tags: [] })).toEqual({
      verticalIds: [],
      allergenTagSlugs: [],
    });
  });
});

describe("projectVerticalSubtitle (public flight sanitizer)", () => {
  it("maps the pair to snake_case and OMITS empty sides", () => {
    expect(projectVerticalSubtitle({ subtitleFa: "میدان قهوه", subtitleEn: null })).toEqual({
      subtitle_fa: "میدان قهوه",
    });
    expect(projectVerticalSubtitle({ subtitleFa: "", subtitleEn: "x" })).toEqual({ subtitle_en: "x" });
  });

  it("an absent pair adds NO keys (flight shape additive-safe)", () => {
    expect(projectVerticalSubtitle({})).toEqual({});
    expect(projectVerticalSubtitle({ subtitleFa: null, subtitleEn: null })).toEqual({});
  });
});
