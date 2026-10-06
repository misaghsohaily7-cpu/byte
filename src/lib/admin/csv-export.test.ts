/**
 * csv-export.test.ts — Rail E9 Win 2: RFC-4180 encoding, BOM, empty cells,
 * quoting, plus the pure recipe/ingredient row builders.
 */
import { describe, expect, it } from "vitest";

import { csvCell, toCsv } from "./csv-export";
import { INGREDIENT_CSV_HEADERS, RECIPE_CSV_HEADERS, ingredientCsvRows, recipeCsvRows } from "./csv-rows";

describe("Rail E9 Win 2 — toCsv", () => {
  it("4. produces a header row followed by one line per data row", () => {
    const csv = toCsv(["a", "b"], [[1, 2], [3, 4]]);
    expect(csv.slice(1)).toBe("a,b\n1,2\n3,4"); // slice(1) drops the BOM
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });

  it("5. quotes cells containing commas, quotes or newlines", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("plain")).toBe("plain");
  });

  it("6. keeps the UTF-8 BOM so Excel renders Persian correctly", () => {
    const csv = toCsv(["نام"], [["نان تست"]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("نان تست");
  });

  it("7. renders null/undefined cells as empty strings", () => {
    const csv = toCsv(["x", "y"], [[null, undefined], ["", 0]]);
    expect(csv.slice(1)).toBe("x,y\n,\n,0");
  });
});

describe("Rail E9 Win 2 — row builders", () => {
  it("recipe rows follow the documented columns", () => {
    expect([...RECIPE_CSV_HEADERS]).toEqual([
      "titleFa",
      "slug",
      "vertical",
      "status",
      "calories",
      "updatedAt",
    ]);
    const rows = recipeCsvRows([
      {
        titleFa: "نان",
        slug: "nan",
        verticalNameEn: "bakery",
        published: false,
        calories: null,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    expect(rows[0]).toEqual(["نان", "nan", "bakery", "draft", null, "2026-01-01T00:00:00.000Z"]);
  });

  it("ingredient rows join worlds + tags and carry kcal + usage", () => {
    expect([...INGREDIENT_CSV_HEADERS]).toEqual([
      "nameFa",
      "nameEn",
      "type",
      "unit",
      "verticals",
      "tags",
      "kcalPer100",
      "usedInCount",
    ]);
    const rows = ingredientCsvRows([
      {
        nameFa: "آرد",
        nameEn: "flour",
        type: "flour",
        unit: "g",
        verticalIds: ["bakery", "pastry"],
        tagSlugs: ["gluten"],
        caloriesPer100g: 364,
        usageCount: 3,
      },
    ]);
    expect(rows[0]).toEqual(["آرد", "flour", "flour", "g", "bakery pastry", "gluten", 364, 3]);
  });
});
