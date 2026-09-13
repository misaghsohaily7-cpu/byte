import { describe, expect, it } from "vitest";
import {
  filterIngredientsForVertical,
  isSharedAcrossWorlds,
  sortByRelevance,
  type VerticalAware,
} from "./ingredient-filter";

interface Ing extends VerticalAware {
  id: string;
  nameFa: string;
  nameEn: string;
}

/* THE 10-ingredient matrix from the R2a spec. The five extra rows live ONLY
   in worlds the assertions don't probe, so each asserted result is exact. */
const FIXTURES: Ing[] = [
  { id: "water", nameFa: "آب", nameEn: "water", verticals: ["shared"] },
  { id: "flour", nameFa: "farina", nameEn: "flour", verticals: ["bakery", "pastry"] },
  { id: "chicken", nameFa: "chicken", nameEn: "chicken", verticals: ["cooking", "health"] },
  { id: "coffee-bean", nameFa: "coffee bean", nameEn: "coffee-bean", verticals: ["coffee"] },
  { id: "mint", nameFa: "mint", nameEn: "mint", verticals: ["drinks"] },
  { id: "butter", nameFa: "butter", nameEn: "butter", verticals: ["pastry"] },
  { id: "almond-flour", nameFa: "almond flour", nameEn: "almond-flour", verticals: ["pastry", "health"] },
  { id: "yogurt", nameFa: "yogurt", nameEn: "yogurt", verticals: ["health"] },
  { id: "cinnamon", nameFa: "cinnamon", nameEn: "cinnamon", verticals: ["pastry"] },
  { id: "oats", nameFa: "oats", nameEn: "oats", verticals: ["health"] },
];

const ids = (list: Ing[]) => list.map((i) => i.id).sort();

describe("filterIngredientsForVertical — the R2a spec matrix", () => {
  it("bakery → water(shared) + flour only", () => {
    expect(ids(filterIngredientsForVertical(FIXTURES, "bakery"))).toEqual(["flour", "water"]);
  });
  it("cooking → water(shared) + chicken only", () => {
    expect(ids(filterIngredientsForVertical(FIXTURES, "cooking"))).toEqual(["chicken", "water"]);
  });
  it("coffee → water(shared) + coffee-bean only", () => {
    expect(ids(filterIngredientsForVertical(FIXTURES, "coffee"))).toEqual(["coffee-bean", "water"]);
  });
  it("drinks → water(shared) + mint only", () => {
    expect(ids(filterIngredientsForVertical(FIXTURES, "drinks"))).toEqual(["mint", "water"]);
  });
  it("never shows irrelevant rows by default (honesty rule)", () => {
    for (const v of ["bakery", "cooking", "coffee", "drinks"]) {
      const out = filterIngredientsForVertical(FIXTURES, v);
      expect(out.every((i) => i.verticals.includes(v) || i.verticals.includes("shared"))).toBe(true);
    }
  });
});

describe("filterIngredientsForVertical — search override + hygiene", () => {
  it("a name query pulls an otherwise-irrelevant ingredient (escape hatch)", () => {
    const out = filterIngredientsForVertical(FIXTURES, "coffee", "chick");
    expect(ids(out)).toEqual(["chicken", "coffee-bean", "water"]);
  });
  it("search matches EITHER locale, trimmed + case-insensitive", () => {
    expect(ids(filterIngredientsForVertical(FIXTURES, "drinks", "  آب "))).toEqual([
      "mint",
      "water",
    ]);
    const lat = ids(filterIngredientsForVertical(FIXTURES, "drinks", "CiNnAmoN"));
    expect(lat).toEqual(["cinnamon", "mint", "water"]); // water rides along: shared
  });
  it("unknown vertical keeps only shared rows and never throws", () => {
    expect(ids(filterIngredientsForVertical(FIXTURES, "unknown-world"))).toEqual(["water"]);
  });
});

describe("sortByRelevance", () => {
  it("direct vertical hit first, shared second, alphabetical nameFa inside each group", () => {
    const list: Ing[] = [
      { id: "water", nameFa: "b-water", nameEn: "w", verticals: ["shared"] },
      { id: "rye", nameFa: "a-rye", nameEn: "r", verticals: ["bakery"] },
      { id: "salt", nameFa: "c-salt", nameEn: "s", verticals: ["shared"] },
      { id: "wheat", nameFa: "b-wheat", nameEn: "h", verticals: ["bakery"] },
    ];
    expect(sortByRelevance(list, "bakery").map((i) => i.id)).toEqual([
      "rye", // bakery, alpha first
      "wheat", // bakery
      "water", // shared, alpha first
      "salt", // shared
    ]);
  });
  it("input array is never mutated", () => {
    const list = [...FIXTURES];
    const before = list.map((i) => i.id).join(",");
    sortByRelevance(list, "bakery");
    expect(list.map((i) => i.id).join(",")).toBe(before);
  });
});

describe("isSharedAcrossWorlds — admin SHARED chip on REAL data", () => {
  const ALL = ["bakery", "pastry", "cooking", "health", "coffee", "drinks"];
  it("sentinel counts", () => {
    expect(isSharedAcrossWorlds({ verticals: ["shared"] }, ALL)).toBe(true);
  });
  it("a universal ingredient (every world) counts", () => {
    expect(isSharedAcrossWorlds({ verticals: ALL }, ALL)).toBe(true);
  });
  it("a partial multi-world ingredient does NOT count as shared", () => {
    expect(isSharedAcrossWorlds({ verticals: ["bakery", "pastry"] }, ALL)).toBe(false);
  });
  it("empty world list is never shared (no vacuous truth)", () => {
    expect(isSharedAcrossWorlds({ verticals: ["bakery"] }, [])).toBe(false);
  });
});
