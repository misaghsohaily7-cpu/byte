import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ingredientSchema } from "./import";

const readRows = (file: string): unknown[] =>
  JSON.parse(readFileSync(path.join(process.cwd(), "prisma", "data", file), "utf8")) as unknown[];

describe("curated ingredient registry import contract", () => {
  it("keeps the stable slug as the created database id", () => {
    const rows = readRows("registry-p5.json");
    const parsed = rows.map((row) => ingredientSchema.parse(row));
    expect(parsed).toHaveLength(80);
    expect(new Set(parsed.map((row) => row.id)).size).toBe(parsed.length);
    expect(parsed.find((row) => row.id === "herb-basil-fresh")).toMatchObject({
      nameFa: "ریحان تازه",
      nameEn: "Fresh Basil",
      type: "herb",
      unit: "g",
      updateExisting: false,
    });
  });

  it("repairs existing ids explicitly and preserves partial-update intent", () => {
    const rows = readRows("ingredient-registry-repairs.json");
    const parsed = rows.map((row) => ingredientSchema.parse(row));
    expect(parsed).toHaveLength(30);
    expect(parsed.every((row) => row.updateExisting)).toBe(true);
    expect(parsed.find((row) => row.id === "water")).toMatchObject({
      unit: "g",
      updateExisting: true,
    });
    expect(parsed.find((row) => row.id === "sugar")).toMatchObject({
      type: "sweetener",
      unit: "g",
      updateExisting: true,
    });
    for (const id of ["coconut-milk", "almond-milk", "soy-milk", "rice-milk", "milk-oat-plant-based"]) {
      expect(parsed.find((row) => row.id === id)).toMatchObject({
        type: "liquid",
        updateExisting: true,
      });
    }
    expect(parsed.find((row) => row.id === "egg-whole-fresh")).toMatchObject({
      type: "egg",
      updateExisting: true,
    });
  });
});
