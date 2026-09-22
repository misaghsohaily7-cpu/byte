/**
 * bulk-edit.test.ts — UI4 conservative bulk-write contract.
 *
 * Pins the mandate: verticals additive, groups fill-only (overwrite is an
 * explicit opt-in), vocabulary-pruned, tags append-only with non-facet rows
 * skipped. No jsdom needed — everything here is pure.
 */
import { describe, expect, it } from "vitest";

import {
  applyBulkOntology,
  bulkGroupsForSelectedVerticals,
  bulkPayloadFromResult,
  isBulkOpEmpty,
  splitFacetTagSlugs,
  type BulkRow,
} from "./bulk-edit";
import { INGREDIENT_GROUP_VOCAB } from "./vertical-builders";

const VOCAB = INGREDIENT_GROUP_VOCAB;

/** tag registry facet map for the fixtures */
const GROUP_BY_SLUG = new Map<string, string | null>([
  ["gluten", "allergen"],
  ["milk", "allergen"],
  ["vegan", "dietary"],
  ["gluten-free", "dietary"],
  ["sourdough", "heritage"], // a NON-facet tag group
]);

const row = (over: Partial<BulkRow> = {}): BulkRow => ({
  verticalIds: [],
  defaultGroups: {},
  tagSlugs: [],
  ...over,
});

describe("UI4 — verticals are additive (never removed)", () => {
  it("unions with the row's existing worlds and dedupes", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"] }),
      { verticalIds: ["coffee", "bakery"] },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.verticalIds).toEqual(["bakery", "coffee"]);
  });

  it("a sandbox row (no world) can be promoted by bulk", () => {
    const r = applyBulkOntology(row(), { verticalIds: ["pastry"] }, VOCAB, GROUP_BY_SLUG);
    expect(r.verticalIds).toEqual(["pastry"]);
  });

  it("no verticals in the op leaves the row's worlds untouched", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["drinks"] }),
      { tagSlugs: ["vegan"] },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.verticalIds).toEqual(["drinks"]);
  });
});

describe("UI4 — groups are fill-only unless overwrite is explicit", () => {
  it("fills a missing entry", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"] }),
      { verticalIds: ["bakery"], groups: { bakery: "FLOURS" } },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.defaultGroupJson).toEqual({ bakery: "FLOURS" });
  });

  it("does NOT clobber an existing curated entry by default", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"], defaultGroups: { bakery: "LIQUIDS" } }),
      { groups: { bakery: "FLOURS" } },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.defaultGroupJson).toEqual({ bakery: "LIQUIDS" });
  });

  it("overwrite=true replaces it", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"], defaultGroups: { bakery: "LIQUIDS" } }),
      { groups: { bakery: "FLOURS" }, overwrite: true },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.defaultGroupJson).toEqual({ bakery: "FLOURS" });
  });

  it("ignores a group for a world the row is not in", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"] }),
      { groups: { coffee: "BEANS" } },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.defaultGroupJson).toEqual({});
  });

  it("prunes tokens outside the vocabulary (G10)", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"] }),
      { verticalIds: ["bakery"], groups: { bakery: "NOT_A_REAL_GROUP" }, overwrite: true },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.defaultGroupJson).toEqual({});
  });
});

describe("UI4 — tags are append-only facets", () => {
  it("appends and splits by facet, never removing existing facets", () => {
    const r = applyBulkOntology(
      row({ tagSlugs: ["gluten", "vegan"] }),
      { tagSlugs: ["milk", "gluten-free"] },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.allergenTagSlugs).toEqual(["gluten", "milk"]);
    expect(r.dietaryTagSlugs).toEqual(["gluten-free", "vegan"]);
    expect(r.tagsSkipped).toBe(false);
  });

  it("skips the tag portion when the row carries non-facet tags (append-only truth)", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"], tagSlugs: ["sourdough"] }),
      { tagSlugs: ["vegan"] },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.tagsSkipped).toBe(true);
    // tags untouched — no facet arrays shipped
    expect(r.allergenTagSlugs).toBeUndefined();
    expect(r.dietaryTagSlugs).toBeUndefined();
    // …while a co-applied world still lands
    expect(r.verticalIds).toEqual(["bakery"]);
  });

  it("emits no tag fields when the append changes nothing (idempotent)", () => {
    const r = applyBulkOntology(
      row({ tagSlugs: ["vegan"] }),
      { tagSlugs: ["vegan"] },
      VOCAB,
      GROUP_BY_SLUG,
    );
    expect(r.allergenTagSlugs).toBeUndefined();
    expect(r.dietaryTagSlugs).toBeUndefined();
    expect(r.tagsSkipped).toBe(false);
  });

  it("ignores slugs unknown to the registry (existence-checked by the API too)", () => {
    const r = applyBulkOntology(row(), { tagSlugs: ["ghost-tag"] }, VOCAB, GROUP_BY_SLUG);
    expect(r.allergenTagSlugs).toBeUndefined();
    expect(r.dietaryTagSlugs).toBeUndefined();
  });
});

describe("UI4 — payload + vocabulary helpers", () => {
  it("payloadFromResult ships verticals + groups, facets only when present", () => {
    const r = applyBulkOntology(
      row({ verticalIds: ["bakery"] }),
      { verticalIds: ["bakery"], groups: { bakery: "FLOURS" } },
      VOCAB,
      GROUP_BY_SLUG,
    );
    const p = bulkPayloadFromResult(r);
    expect(p.verticalIds).toEqual(["bakery"]);
    expect(p.defaultGroupJson).toEqual({ bakery: "FLOURS" });
    expect("allergenTagSlugs" in p).toBe(false);
    expect("dietaryTagSlugs" in p).toBe(false);
  });

  it("group palette is offered only for worlds that have one", () => {
    const g = bulkGroupsForSelectedVerticals(["bakery", "coffee", "unknown-world"], VOCAB);
    expect(Object.keys(g).sort()).toEqual(["bakery", "coffee"]);
    expect(g.coffee).toContain("BEANS");
  });

  it("isBulkOpEmpty guards the Apply button", () => {
    expect(isBulkOpEmpty({})).toBe(true);
    expect(isBulkOpEmpty({ overwrite: true })).toBe(true);
    expect(isBulkOpEmpty({ verticalIds: ["bakery"] })).toBe(false);
    expect(isBulkOpEmpty({ groups: { bakery: "FLOURS" } })).toBe(false);
    expect(isBulkOpEmpty({ tagSlugs: ["vegan"] })).toBe(false);
  });

  it("splitFacetTagSlugs classifies allergens, dietary, and everything else", () => {
    const s = splitFacetTagSlugs(["gluten", "vegan", "sourdough"], GROUP_BY_SLUG);
    expect(s.allergen).toEqual(["gluten"]);
    expect(s.dietary).toEqual(["vegan"]);
    expect(s.other).toEqual(["sourdough"]);
  });
});
