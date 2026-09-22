/**
 * ingredient-search-picker.test.tsx — UI1 render contract.
 *
 * No jsdom in this repo (no new deps), so the INTERACTION layer (typing,
 * opening) can't be event-tested here; what CAN be pinned server-side is
 * what the dropdown must RENDER once results exist: the highlighted match
 * (the search module's escaped HTML), the matchType badge, the group badge,
 * and the bilingual no-matches state. The typing itself is pinned end to end
 * by ingredient-search.test.ts (same implementation) plus the live page.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PickerResults } from "./ingredient-search-picker";
import { searchIngredients } from "@/lib/admin/ingredient-search";
import type { PickerIngredient } from "./bread-builder";

const groupOf = (i: PickerIngredient) => i.type.toUpperCase();

// the component maps verticalIds → verticals before searching; the tests must
// do the same (Searchable requires verticals — PickerIngredient has ids)
const withV = (i: PickerIngredient) => ({ ...i, verticals: i.verticalIds ?? [] });

const tomato: PickerIngredient = {
  id: "tomato",
  nameFa: "گوجه‌فرنگی",
  nameEn: "Tomato",
  type: "additive",
  waterFactor: 0,
  verticalIds: ["cooking", "health"],
};

describe("UI1 — PickerResults renders the search contract", () => {
  it("wraps the matched range in <mark> and shows the matchType badge", () => {
    const results = searchIngredients("گوجه", [withV(tomato)], "bakery");
    const html = renderToString(
      <PickerResults results={results} onPick={() => {}} groupOf={groupOf} />,
    );
    expect(results).toHaveLength(1);
    // the highlight lands on the Persian name
    expect(html).toContain("<mark>گوجه</mark>");
    // the badge is labeled with the match quality (prefix here — see the
    // search tests: "گوجه" is a prefix of "گوجه‌فرنگی")
    expect(html).toContain("prefix");
    // the group badge + vertical chips still render
    expect(html).toContain("ADDITIVE");
    expect(html).toContain("cooking");
  });

  it("marks the match quality for every rank", () => {
    const pool: PickerIngredient[] = [
      { id: "honey", nameFa: "عسل", nameEn: "Honey", type: "additive", waterFactor: 0, verticalIds: ["bakery"] },
      { id: "honeydew", nameFa: "عسل", nameEn: "Honeydew", type: "additive", waterFactor: 0, verticalIds: ["bakery"] },
      { id: "pure-honey", nameFa: "عسل", nameEn: "Pure Honey", type: "additive", waterFactor: 0, verticalIds: ["bakery"] },
    ];
    const html = renderToString(
      <PickerResults
        results={searchIngredients("honey", pool.map(withV), "bakery")}
        onPick={() => {}}
        groupOf={groupOf}
      />,
    );
    expect(html).toContain("exact");
    expect(html).toContain("prefix");
    expect(html).toContain("substr");
  });

  it("an empty query renders the plain list with NO badge and NO mark", () => {
    const html = renderToString(
      <PickerResults
        results={searchIngredients("", [withV(tomato)], "cooking")}
        onPick={() => {}}
        groupOf={groupOf}
      />,
    );
    expect(html).toContain("Tomato");
    expect(html).not.toContain("<mark>");
  });

  it("renders the bilingual no-matches state with a create hint", () => {
    const html = renderToString(
      <PickerResults results={[]} onPick={() => {}} groupOf={groupOf} />,
    );
    expect(html).toContain("No matches");
    expect(html).toContain("هیچ نتیجه‌ای");
    expect(html).toContain("create");
  });

  it("renders every result the search returned (max 20 from the search)", () => {
    const pool: PickerIngredient[] = Array.from({ length: 250 }, (_, k) => ({
      id: `aa-${String(k + 1).padStart(3, "0")}`,
      nameFa: `آرد نمونه ${k + 1}`,
      nameEn: `Sample Flour ${k + 1}`,
      type: "flour",
      waterFactor: 0,
      verticalIds: ["bakery"],
    }));
    const results = searchIngredients("flour", pool.map(withV), "bakery");
    expect(results).toHaveLength(20);
    const html = renderToString(
      <PickerResults results={results} onPick={() => {}} groupOf={groupOf} />,
    );
    // exactly one <mark> per rendered row — the search's cap, reflected in
    // the DOM (no jsdom, so count the markup it produced)
    expect((html.match(/<mark>/g) ?? []).length).toBe(20);
    expect(html).toContain("Flour</mark>");
  });
});
