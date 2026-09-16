/**
 * builder-formula.test.ts — R2b-2 pins for the shared builder layer.
 *
 * The flour referee, the group resolution and the pastry ratio math are the
 * contract BOTH extracted builders inherit; the dispatcher mapping lives
 * here too so the route → surface truth is pinned in one place.
 */
import { describe, expect, it } from "vitest";
import {
  applyFlourLock,
  BAKERY_GROUPS,
  builderSurfaceForVertical,
  flourVerdict,
  groupOfIngredient,
  PASTRY_GROUPS,
  pastryRatios,
  ratioReadout,
  sumGroupPct,
  type BuilderIngredient,
} from "./builder-formula";

describe("groupOfIngredient — pastry vocabulary, curated-first", () => {
  const flour: BuilderIngredient = {
    type: "flour",
    defaultGroups: { bakery: "FLOURS", pastry: "FLOURS" },
  };
  it("ONT1 curated default wins (sugar → SUGARS in pastry)", () => {
    const sugar: BuilderIngredient = { type: "additive", defaultGroups: { pastry: "SUGARS" } };
    expect(groupOfIngredient(sugar, "pastry")).toBe("SUGARS");
    expect(groupOfIngredient(sugar, "bakery")).toBe("ADD-INS");
  });
  it("type fallback: flour→FLOURS, fat→FATS, water→LIQUIDS", () => {
    expect(groupOfIngredient({ ...flour, defaultGroups: null }, "pastry")).toBe("FLOURS");
    expect(groupOfIngredient({ type: "fat" }, "pastry")).toBe("FATS");
    expect(groupOfIngredient({ type: "water" }, "pastry")).toBe("LIQUIDS");
  });
  it("yeast (type leaven) is NOT a chemical LEAVENER in pastry → OTHER", () => {
    expect(groupOfIngredient({ type: "leaven" }, "pastry")).toBe("OTHER");
    // …but it stays LEAVENING in the bakery vocabulary
    expect(groupOfIngredient({ type: "leaven" }, "bakery")).toBe("LEAVENING");
  });
  it("salt has no pastry group — its type maps to FLAVORINGS", () => {
    expect(groupOfIngredient({ type: "salt" }, "pastry")).toBe("FLAVORINGS");
    expect(groupOfIngredient({ type: "salt" }, "bakery")).toBe("SALT");
  });
  it("curated value outside the vertical vocabulary is rejected (G10)", () => {
    const stale: BuilderIngredient = { type: "additive", defaultGroups: { pastry: "SWEETENERS" } };
    expect(groupOfIngredient(stale, "pastry")).toBe("OTHER");
  });
  it("unknown/absent ingredient → OTHER", () => {
    expect(groupOfIngredient({ type: "mystery" }, "pastry")).toBe("OTHER");
    expect(groupOfIngredient(null, "pastry")).toBe("OTHER");
  });
  it("the 11-group pastry palette is exactly the shipped vocabulary", () => {
    expect(PASTRY_GROUPS.map((g) => g.key)).toEqual([
      "FLOURS", "SUGARS", "FATS", "EGGS", "DAIRY", "LIQUIDS",
      "LEAVENERS", "FLAVORINGS", "FILLINGS", "TOPPINGS", "OTHER",
    ]);
    expect(PASTRY_GROUPS.every((g) => g.fa.length > 0)).toBe(true);
    expect(BAKERY_GROUPS.map((g) => g.key)).toContain("SALT");
    expect(PASTRY_GROUPS.map((g) => g.key)).not.toContain("SALT");
  });
});

describe("applyFlourLock — the shared referee logic", () => {
  const isF = (r: { isFlour?: boolean }) => !!r.isFlour;
  it("forces the LONE flour to the 100% base", () => {
    const out = applyFlourLock(
      [{ isFlour: true, bakersPct: 55 }, { isFlour: false, bakersPct: 85 }],
      isF,
    );
    expect(out[0].bakersPct).toBe(100);
  });
  it("leaves ≥2-flour blends exactly as stored (the Σ verdict referees)", () => {
    const rows = [
      { isFlour: true, bakersPct: 60 },
      { isFlour: true, bakersPct: 40 },
    ];
    expect(applyFlourLock(rows, isF)).toBe(rows);
  });
  it("no flour → untouched reference", () => {
    const rows = [{ isFlour: false, bakersPct: 100 }];
    expect(applyFlourLock(rows, isF)).toBe(rows);
  });
});

describe("flourVerdict — one wording for every builder", () => {
  it("green at exactly 100", () => {
    expect(flourVerdict(100)).toEqual({ ok: true, text: "Σ FLOUR = 100 ✓" });
  });
  it("red when the blend is off, value echoed", () => {
    const v = flourVerdict(90);
    expect(v.ok).toBe(false);
    expect(v.text).toContain("≠ 100");
    expect(v.text).toContain("90.0%");
    expect(v.text).toContain("FIX THE BLEND");
  });
});

describe("ratio readouts — the pastry signature (pure)", () => {
  it("sugar 85 / flour 100 → '0.85 : 1'", () => {
    expect(ratioReadout(85, 100)).toBe("0.85 : 1");
  });
  it("formats to two decimals (1:1 → '1.00 : 1')", () => {
    expect(ratioReadout(100, 100)).toBe("1.00 : 1");
  });
  it("absent numerator or absent flour → null (surface renders —)", () => {
    expect(ratioReadout(0, 100)).toBeNull();
    expect(ratioReadout(85, 0)).toBeNull();
  });
  it("sumGroupPct sums only the asked group", () => {
    const rows = [{ group: "SUGARS", bakersPct: 50 }, { group: "SUGARS", bakersPct: 35 }, { group: "FATS", bakersPct: 60 }];
    expect(sumGroupPct(rows, "SUGARS")).toBe(85);
    expect(sumGroupPct(rows, "EGGS")).toBe(0);
  });
  it("pastryRatios composes the three chips from group sums", () => {
    const rows = [
      { group: "FLOURS", bakersPct: 100 },
      { group: "SUGARS", bakersPct: 85 },
      { group: "FATS", bakersPct: 60 },
      { group: "EGGS", bakersPct: 50 },
    ];
    expect(pastryRatios(rows)).toEqual({
      sugar: "0.85 : 1",
      fat: "0.60 : 1",
      egg: "0.50 : 1",
    });
  });
  it("absent groups read null (egg-free formula)", () => {
    expect(
      pastryRatios([
        { group: "FLOURS", bakersPct: 100 },
        { group: "SUGARS", bakersPct: 70 },
      ]),
    ).toEqual({ sugar: "0.70 : 1", fat: null, egg: null });
  });
});

describe("builderSurfaceForVertical — the dispatcher mapping", () => {
  it("bakery and pastry own dedicated surfaces", () => {
    expect(builderSurfaceForVertical("bakery")).toBe("bakery");
    expect(builderSurfaceForVertical("pastry")).toBe("pastry");
  });
  it("cooking/health/coffee/drinks and unknowns still render the generic surface", () => {
    expect(builderSurfaceForVertical("cooking")).toBe("generic");
    expect(builderSurfaceForVertical("health")).toBe("generic");
    expect(builderSurfaceForVertical("coffee")).toBe("generic");
    expect(builderSurfaceForVertical(null)).toBe("generic");
    expect(builderSurfaceForVertical(undefined)).toBe("generic");
  });
});
