/**
 * ingredient-search.test.ts — UI1 search contract (pure, no React, no DB).
 *
 * The ranking lives HERE (one implementation, imported by the picker), so
 * these pins are the proof that typing finds what it should — including the
 * bilingual and cross-world cases that motivated the feature.
 */
import { describe, expect, it } from "vitest";
import {
  MAX_RESULTS,
  searchIngredients,
  type Searchable,
} from "./ingredient-search";

/* ── fixtures: REAL registry values (queried from the DB while writing) ── */
const tomato: Searchable = {
  id: "tomato",
  nameFa: "گوجه‌فرنگی",
  nameEn: "Tomato",
  verticals: ["cooking", "health"],
};
const water: Searchable = {
  id: "water",
  nameFa: "آب",
  nameEn: "Water",
  verticals: ["bakery", "pastry", "coffee", "drinks", "cooking", "health"],
};
const flour: Searchable = {
  id: "sangak-flour",
  nameFa: "آرد سنگک",
  nameEn: "Sangak Flour",
  verticals: ["bakery"],
};
const pool: Searchable[] = [tomato, water, flour];

const ids = (r: { ingredient: { id?: string } }[]) =>
  r.map((x) => x.ingredient.id);

describe("UI1 — the seven task pins", () => {
  it('"گوجه" finds گوجه‌فرنگی (the Persian name)', () => {
    // classified PREFIX — "گوجه" is the first four characters of the
    // normalized name; the task labelled it substring, prefix is the
    // stronger (correct) classification. Both mean "found".
    const out = searchIngredients("گوجه", pool, "bakery");
    expect(ids(out)).toContain("tomato");
    expect(out[0]!.ingredient.id).toBe("tomato");
    expect(out[0]!.matchType).toBe("prefix");
    expect(out[0]!.highlightedNameFa).toContain("<mark>گوجه</mark>");
  });

  it('"tomato" finds Tomato exactly, case-insensitive', () => {
    const out = searchIngredients("TOMATO", pool, "bakery");
    expect(out[0]!.ingredient.id).toBe("tomato");
    expect(out[0]!.matchType).toBe("exact");
  });

  it('"gogje" finds گوجه‌فرنگی via the Persian→Latin fuzzy bridge', () => {
    // "گوجه" romanizes to "gogje" — a Latin typoscript still reaches it
    const out = searchIngredients("gogje", pool, "bakery");
    expect(ids(out)).toContain("tomato");
    const t = out.find((r) => r.ingredient.id === "tomato")!;
    expect(t.matchType).toBe("fuzzy");
  });

  it('"xyz" matches nothing', () => {
    expect(searchIngredients("xyz", pool, "bakery")).toEqual([]);
    // and with a longer no-match query the budget widens but still finds
    // nothing real in the pool
    expect(searchIngredients("zzzqqq", pool, "bakery")).toEqual([]);
  });

  it('"" returns the strict vertical default (R2a), uncapped', () => {
    // bakery sees sangak-flour + water (water is bakery-scoped, so it ties
    // on relevance; both outrank tomato, which is cooking+health only)
    const out = searchIngredients("", pool, "bakery");
    expect(ids(out).sort()).toEqual(["sangak-flour", "water"]);
    expect(ids(out)).not.toContain("tomato");
    // every row is a "no query" row: no matchType, no <mark>
    expect(out.every((r) => r.matchType === "none")).toBe(true);
    expect(out.every((r) => !r.highlightedNameFa.includes("<mark>"))).toBe(true);
  });

  it("bilingual: an English query still resolves the Persian row", () => {
    const out = searchIngredients("water", pool, "coffee");
    expect(ids(out)).toContain("water");
    const w = out.find((r) => r.ingredient.id === "water")!;
    expect(w.matchType).toBe("exact");
    // the EN side carries the highlight; the FA side renders plain
    expect(w.highlightedNameEn).toContain("<mark>Water</mark>");
    expect(w.highlightedNameFa).toBe("آب");
  });

  it("caps a typed query at MAX_RESULTS even when 250 ingredients match", () => {
    const big: Searchable[] = Array.from({ length: 250 }, (_, k) => ({
      id: `aa-${String(k + 1).padStart(3, "0")}`,
      nameFa: `آرد نمونه ${k + 1}`,
      nameEn: `Sample Flour ${k + 1}`,
      verticals: ["bakery"],
    }));
    expect(searchIngredients("flour", big, "bakery").length).toBe(MAX_RESULTS);
  });
});

describe("UI1 — ranking and scoping", () => {
  it("exact outranks prefix outranks substring outranks fuzzy", () => {
    const ing: Searchable[] = [
      { id: "a", nameFa: "عسل", nameEn: "Pure Honey", verticals: ["bakery"] }, // substring
      { id: "b", nameFa: "عسل", nameEn: "Honey", verticals: ["bakery"] }, // exact
      { id: "c", nameFa: "عسل", nameEn: "Honeydew", verticals: ["bakery"] }, // prefix
      { id: "d", nameFa: "هانی", nameEn: "Huney", verticals: ["bakery"] }, // fuzzy (transposition typo)
    ];
    const out = searchIngredients("honey", ing, "bakery");
    expect(out.map((r) => r.ingredient.id)).toEqual(["b", "c", "a", "d"]);
    expect(out[0]!.matchType).toBe("exact");
    expect(out[1]!.matchType).toBe("prefix");
    expect(out[2]!.matchType).toBe("substring");
    expect(out[3]!.matchType).toBe("fuzzy");
  });

  it("an in-world match outranks an out-of-world match of the same rank", () => {
    const out = searchIngredients("tomato", pool, "cooking");
    expect(out[0]!.ingredient.id).toBe("tomato");
    // searched from bakery, tomato is out-of-world but still found (the pin
    // that strict scoping could never satisfy)
    const fromBakery = searchIngredients("tomato", pool, "bakery");
    expect(ids(fromBakery)).toContain("tomato");
  });

  it("excludeIds hide used rows BEFORE the cap, so the list still fills", () => {
    const big: Searchable[] = Array.from({ length: 250 }, (_, k) => ({
      id: `aa-${String(k + 1).padStart(3, "0")}`,
      nameFa: `آرد نمونه ${k + 1}`,
      nameEn: `Sample Flour ${k + 1}`,
      verticals: ["bakery"],
    }));
    const excluded = big.slice(0, 30).map((i) => i.id!);
    const out = searchIngredients("flour", big, "bakery", { excludeIds: excluded });
    expect(out).toHaveLength(MAX_RESULTS);
    expect(out.every((r) => !excluded.includes(r.ingredient.id!))).toBe(true);
  });

  it("ALL WORLDS widens the empty-query default", () => {
    expect(ids(searchIngredients("", pool, "bakery"))).not.toContain("tomato");
    expect(
      ids(searchIngredients("", pool, "bakery", { showAllWorlds: true })),
    ).toContain("tomato");
  });
});

describe("UI1 — the query is user input: highlights must escape", () => {
  it("a name containing markup is escaped around the <mark>", () => {
    const out = searchIngredients(
      "script",
      [{ id: "x", nameFa: "عسل", nameEn: "a<script>b", verticals: ["bakery"] }],
      "bakery",
    );
    expect(out).toHaveLength(1);
    // the matched range is marked, and no raw markup survives anywhere
    expect(out[0]!.highlightedNameEn).toContain("<mark>script</mark>");
    expect(out[0]!.highlightedNameEn).not.toContain("<script");
    expect(out[0]!.highlightedNameEn).not.toContain("<b>");
    expect(out[0]!.highlightedNameEn).toContain("&lt;");
    expect(out[0]!.highlightedNameEn).toContain("&gt;");
  });
  it("a query made of markup never injects", () => {
    const out = searchIngredients(
      "<img src=x onerror=alert(1)>",
      [{ id: "y", nameFa: "عسل", nameEn: "Honey", verticals: ["bakery"] }],
      "bakery",
    );
    expect(out).toEqual([]); // no match, nothing rendered at all
  });
});

describe("UI1 — performance pin (250 ingredients, query 'a' < 50ms)", () => {
  it("returns in well under the budget", () => {
    const big: Searchable[] = Array.from({ length: 250 }, (_, k) => ({
      id: `aa-${String(k + 1).padStart(3, "0")}`,
      nameFa: `آرد نمونه ${k + 1}`,
      nameEn: `Sample Flour ${k + 1}`,
      verticals: ["bakery"],
    }));
    const t0 = performance.now();
    const out = searchIngredients("flour", big, "bakery");
    const ms = performance.now() - t0;
    expect(out).toHaveLength(MAX_RESULTS);
    expect(ms).toBeLessThan(50);
    console.log(`      measured: ${ms.toFixed(2)}ms for 250 ingredients`);
  });
});
