/**
 * registry-seed.test.ts — REG1a/REG1b seed contract.
 *
 * Every data part runs through ONE rule set: the pure rules are imported from
 * the seed itself (one implementation — the test can never agree with a
 * buggy copy), and every record is validated against the CANONICAL
 * vocabulary + tag sets, so what the seed accepts is exactly what the
 * builders render. DB idempotency is proven by running the seed twice from
 * the CLI (the suite has no DB harness by design); the upsert-by-slug
 * contract is pinned here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INGREDIENT_GROUP_VOCAB } from "./vertical-builders";
import {
  VOCAB_MIRROR,
  WATER_FACTORS,
  WATER_FACTOR_NEUTRAL_RESETS,
  curatedWaterFactor,
  fixDensity,
  nutritionOf,
  pruneGroups,
  selectTags,
} from "../../../prisma/seed-registry-p1.mjs";
import { resolveDatabaseUrl } from "../../../prisma/seed-env.mjs";

const SEED_SRC = readFileSync(
  path.join(process.cwd(), "prisma", "seed-registry-p1.mjs"),
  "utf8",
);

/* the two tag families the ontology/taxonomy seeds mint (the ONLY slugs the
 * registry seed may reference — reference-only is the G10 contract) */
const ALLERGEN_SLAGS = [
  "celery", "crustacean", "egg", "fish", "gluten", "lupin", "milk",
  "mollusk", "mustard", "peanut", "sesame", "soy", "sulfite", "tree-nut",
];
const DIETARY_SLAGS = [
  "dairy-free", "gluten-free", "ketogenic", "low-fodmap", "low-glycemic",
  "renal-safe", "vegan", "vegetarian",
];

describe("registry seed database target", () => {
  it("uses an explicit runtime URL before the local .env URL", () => {
    expect(
      resolveDatabaseUrl(
        " postgresql://isolated-test/byte ",
        "DATABASE_URL=postgresql://local/byte",
      ),
    ).toBe("postgresql://isolated-test/byte");
  });

  it("falls back to .env for direct local CLI use", () => {
    expect(
      resolveDatabaseUrl(undefined, "DATABASE_URL=postgresql://local/byte\n"),
    ).toBe("postgresql://local/byte");
  });
});
/* the registry `type` column is open; this is the editable vocabulary the
 * ingredients manager offers (src/app/admin/(panel)/ingredients/
 * ingredients-client.tsx TYPES) — the seed may not write a type the form
 * cannot represent (an edit would silently retype the row) */
const REGISTRY_TYPES = [
  "flour", "water", "salt", "leaven", "fat", "additive",
  "dairy", "egg", "fruit", "grain", "herb", "seed", "legume", "liquid",
  "nut", "produce", "protein", "spice", "sweetener", "other",
];

type SeedRecord = {
  slug: string;
  nameFa?: string;
  nameEn?: string;
  type: string;
  unit?: string | null;
  densityGperMl?: number | null;
  verticals?: string[];
  groups?: Record<string, string> | null;
  tags?: { allergen?: string[]; dietary?: string[] } | null;
  nutritionPer100?: Record<string, number> | null;
};

/**
 * The data parts. There is NO prune-exception list: the vocabulary is the
 * rule, at full strength — a single (vertical → token) pair outside
 * INGREDIENT_GROUP_VOCAB fails the build. (REG1b.5: the four
 * potato/barley/oats/corn `bakery=OTHER` pairs were corrected by the owner
 * to `bakery=ADD-INS`, so the temporary exceptions were removed. REG1e: the
 * part-4 `crackers` row arrived with the same `bakery=OTHER` and was
 * corrected the same way — its siblings breadcrumbs/panko in that part
 * already use ADD-INS.)
 */
const PARTS: { file: string; expected: number }[] = [
  { file: "registry-p1.json", expected: 53 },
  { file: "registry-p2.json", expected: 57 },
  { file: "registry-p3.json", expected: 71 },
  { file: "registry-p4.json", expected: 59 },
  { file: "registry-p5.json", expected: 80 },
];

const loadPart = (file: string): SeedRecord[] =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), "prisma", "data", file), "utf8"),
  ) as SeedRecord[];

describe("REG1a — the seed's vocab mirror cannot drift from the builders", () => {
  it("VOCAB_MIRROR === INGREDIENT_GROUP_VOCAB (the prune and the seed gate one set)", () => {
    expect(VOCAB_MIRROR).toEqual(INGREDIENT_GROUP_VOCAB);
  });
  it("the REG1a tokens landed in both places", () => {
    expect(INGREDIENT_GROUP_VOCAB.drinks).toContain("DISTILLATES");
    expect(INGREDIENT_GROUP_VOCAB.health).toContain("DISTILLATES");
    expect(INGREDIENT_GROUP_VOCAB.bakery).toContain("NUTS_SEEDS");
    expect(INGREDIENT_GROUP_VOCAB.pastry).toContain("NUTS_SEEDS");
    // explicitly NOT added (lead decision: no HERBS_SPICES token)
    expect("HERBS_SPICES" in INGREDIENT_GROUP_VOCAB).toBe(false);
    for (const v of Object.values(INGREDIENT_GROUP_VOCAB)) {
      expect(v).not.toContain("HERBS_SPICES");
    }
  });
});

for (const part of PARTS) {
  const records = loadPart(part.file);

  describe(`seed data — ${part.file} (${part.expected} records)`, () => {
    it("has the expected record count", () => {
      expect(records.length).toBe(part.expected);
    });
    it("every record has a slug, bilingual names, type and unit", () => {
      for (const r of records) {
        expect(typeof r.slug).toBe("string");
        expect(r.slug.length).toBeGreaterThan(0);
        expect(typeof r.nameFa).toBe("string");
        expect(typeof r.nameEn).toBe("string");
        expect(typeof r.type).toBe("string");
        expect(["g", "ml"]).toContain(r.unit);
      }
    });
    it("no duplicate slug inside the part", () => {
      const slugs = records.map((r) => r.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
    });
    it("every vertical is one of the six known worlds and carries a group", () => {
      for (const r of records) {
        expect(r.verticals?.length ?? 0).toBeGreaterThan(0);
        for (const v of r.verticals ?? []) {
          expect(Object.keys(INGREDIENT_GROUP_VOCAB)).toContain(v);
          // a world without a group entry renders ungrouped — data must say
          expect(Object.keys(r.groups ?? {})).toContain(v);
        }
      }
    });
    it("every type is in the registry's editable vocabulary", () => {
      for (const r of records) expect(REGISTRY_TYPES).toContain(r.type);
    });
    it("every referenced tag is a seeded allergen/dietary slug (reference-only)", () => {
      const known = new Set([...ALLERGEN_SLAGS, ...DIETARY_SLAGS]);
      const bad: string[] = [];
      for (const r of records) {
        for (const t of [...(r.tags?.allergen ?? []), ...(r.tags?.dietary ?? [])]) {
          if (!known.has(t)) bad.push(`${r.slug}: ${t}`);
        }
      }
      expect(bad).toEqual([]);
    });
    it("nutrition, when curated, carries explicit numeric values or nulls for every per-100g key", () => {
      for (const r of records) {
        if (r.nutritionPer100 == null) continue;
        for (const k of ["kcal", "protein", "carbs", "fat", "fiber"]) {
          expect(Object.hasOwn(r.nutritionPer100, k), `${r.slug}.${k} must be explicit`).toBe(true);
          const value = r.nutritionPer100[k];
          expect(value === null || (typeof value === "number" && Number.isFinite(value)), `${r.slug}.${k} must be a finite value or unknown (null)`).toBe(true);
        }
      }
    });
    it("NO group token falls outside its vertical's vocabulary (G10, full strength)", () => {
      const violations: string[] = [];
      for (const r of records) {
        const { pruned } = pruneGroups(r);
        for (const p of pruned) violations.push(`${r.slug}: ${p}`);
      }
      expect(violations).toEqual([]);
    });
    it("every ml record carries a density (0 fixes needed)", () => {
      for (const r of records) {
        if (r.unit === "ml") expect(r.densityGperMl).not.toBeNull();
      }
    });
  });
}

describe("REG1a/b/d/e — the rule set is ONE implementation across parts", () => {
  it("every part loads through the same script and the same rules", () => {
    expect(SEED_SRC).toContain("registry-p2.json");
    expect(SEED_SRC).toContain("process.argv[2]");
  });
  it("the parts together cover all curated registry records", () => {
    const records = PARTS.flatMap((part) => loadPart(part.file));
    expect(records).toHaveLength(320);
    expect(new Set(records.map((record) => record.slug)).size).toBe(records.length);
  });
  it("the expanded registry includes separate fresh basil and basil seeds", () => {
    const records = PARTS.flatMap((part) => loadPart(part.file));
    expect(records.find((record) => record.slug === "herb-basil-fresh")?.nameFa).toBe("ریحان تازه");
    expect(records.find((record) => record.slug === "sweet-basil-seeds")?.nameEn).toContain("Basil Seeds");
    expect(records.every((record) => record.unit === "g" || record.unit === "ml")).toBe(true);
  });
});

describe("density facts are never fabricated", () => {
  it("keeps missing ml density unavailable and preserves curated density", () => {
    expect(fixDensity({ unit: "ml", densityGperMl: null })).toEqual({
      density: null,
      missing: true,
    });
    expect(fixDensity({ unit: "ml", densityGperMl: 1.35 })).toEqual({
      density: 1.35,
      missing: false,
    });
    expect(fixDensity({ unit: "g", densityGperMl: null })).toEqual({
      density: null,
      missing: false,
    });
  });
  it("the seed reports missing facts and does not fill them with water density", () => {
    expect(SEED_SRC).toContain("missingDensities");
    expect(SEED_SRC).not.toContain("DENSITY LAW VIOLATED");
    expect(SEED_SRC).not.toContain("DENSITY_DEFAULT");
  });
});

describe("the pure rules", () => {
  it("pruneGroups keeps vocabulary tokens, rejects the rest (G10)", () => {
    expect(
      pruneGroups({
        verticals: ["bakery", "health"],
        groups: { bakery: "FLOURS", health: "GRAINS" },
      }),
    ).toEqual({ kept: { bakery: "FLOURS", health: "GRAINS" }, pruned: [] });
    expect(
      pruneGroups({
        verticals: ["bakery", "coffee"],
        groups: { bakery: "HYDRATION", coffee: "ABV" },
      }),
    ).toEqual({ kept: {}, pruned: ["bakery=HYDRATION", "coffee=ABV"] });
    // the REG1a tokens are accepted on their surfaces
    expect(
      pruneGroups({
        verticals: ["bakery", "drinks"],
        groups: { bakery: "NUTS_SEEDS", drinks: "DISTILLATES" },
      }),
    ).toEqual({ kept: { bakery: "NUTS_SEEDS", drinks: "DISTILLATES" }, pruned: [] });
    // NUTS_SEEDS does not leak into coffee; DISTILLATES not into bakery
    expect(
      pruneGroups({
        verticals: ["coffee", "bakery"],
        groups: { coffee: "NUTS_SEEDS", bakery: "DISTILLATES" },
      }),
    ).toEqual({ kept: {}, pruned: ["coffee=NUTS_SEEDS", "bakery=DISTILLATES"] });
  });
  it("selectTags connects known slugs and SKIPS unknown ones — never mints", () => {
    const known = new Set(["gluten", "vegan"]);
    expect(selectTags({ tags: { allergen: ["gluten"], dietary: ["vegan"] } }, known)).toEqual({
      connect: ["gluten", "vegan"],
      skipped: [],
    });
    expect(selectTags({ tags: { allergen: ["gluten", "tree-nut"], dietary: ["keto"] } }, known)).toEqual({
      connect: ["gluten"],
      skipped: ["tree-nut", "keto"],
    });
  });
  it("nutritionOf: missing → null, present → the value (never a 0-lie)", () => {
    expect(nutritionOf({ nutritionPer100: { kcal: 332, protein: 13.2 } })).toEqual({
      caloriesPer100g: 332,
      proteinPer100g: 13.2,
      carbsPer100g: null,
      fatPer100g: null,
      fiberPer100g: null,
    });
    expect(nutritionOf({})).toEqual({
      caloriesPer100g: null,
      proteinPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
      fiberPer100g: null,
    });
    // an explicit source 0 is kept (honest zero ≠ missing) — the REG1b data
    // carries 28 of them (beef: carbs 0.0, fiber 0.0 …)
    expect(nutritionOf({ nutritionPer100: { fiber: 0 } }).fiberPer100g).toBe(0);
    expect(nutritionOf({ nutritionPer100: { carbs: 0.0, fat: 0.0 } })).toMatchObject({
      carbsPer100g: 0,
      fatPer100g: 0,
    });
    expect(
      nutritionOf({
        nutritionPer100: { kcal: 42 },
        nutritionSource: "USDA FoodData Central #123",
        nutritionUpdatedAt: "2026-10-24T12:00:00.000Z",
      }),
    ).toMatchObject({
      caloriesPer100g: 42,
      nutritionSource: "USDA FoodData Central #123",
      nutritionUpdatedAt: new Date("2026-10-24T12:00:00.000Z"),
    });
  });
});

describe("REG1b.5 — dough hydration factors are scoped and source-backed", () => {
  it("pins only the source-backed bakery liquid factor and resets stale non-liquid factors", () => {
    expect(WATER_FACTORS).toEqual({
      "milk-whole-pasteurized": 0.88,
    });
    expect(WATER_FACTOR_NEUTRAL_RESETS).toEqual([
      "low-fat-milk",
      "egg-whole-fresh",
      "butter-unsalted",
      "heavy-cream",
      "yogurt",
    ]);
  });
  it("every affected slug exists in the loaded parts (no orphan curation)", () => {
    const loaded = new Set(PARTS.flatMap((p) => loadPart(p.file).map((r) => r.slug)));
    for (const slug of [...Object.keys(WATER_FACTORS), ...WATER_FACTOR_NEUTRAL_RESETS]) {
      expect(loaded).toContain(slug);
    }
  });
  it("curatedWaterFactor is exact-match only — every other row keeps 1.0", () => {
    expect(curatedWaterFactor("milk-whole-pasteurized")).toBe(0.88);
    expect(curatedWaterFactor("low-fat-milk")).toBeNull();
    expect(curatedWaterFactor("egg-whole-fresh")).toBeNull();
    expect(curatedWaterFactor("water")).toBeNull();
    expect(curatedWaterFactor("bread-flour")).toBeNull();
    // prototype keys must not leak a factor (hasOwnProperty guard)
    expect(curatedWaterFactor("constructor")).toBeNull();
    expect(curatedWaterFactor("toString")).toBeNull();
    // and NOTHING else in the registry may hold a non-default factor
    const offenders = PARTS.flatMap((p) => loadPart(p.file))
      .filter((r) => curatedWaterFactor(r.slug) != null)
      .map((r) => r.slug)
      .sort();
    expect(offenders).toEqual(Object.keys(WATER_FACTORS).sort());
  });
  it("the seed verifies the factors landed (a silent write failure fails the run)", () => {
    expect(SEED_SRC).toContain("WATER FACTOR NOT APPLIED");
    expect(SEED_SRC).toContain("curatedWaterFactor");
  });
});

describe("idempotency contract (the seed is upsert-by-slug)", () => {
  it("loads by upsert on the slug key, so a second run repairs — never duplicates", () => {
    expect(SEED_SRC).toContain("db.ingredient.upsert");
    expect(SEED_SRC).toContain("where: { id: slug }");
    // a duplicate-slug check runs after load and fails the seed if it fires
    expect(SEED_SRC).toContain("_count: { gt: 1 }");
  });
  it("MERGE vs NEW is decided by an exact slug match (near-duplicates stay new)", () => {
    expect(SEED_SRC).toContain("isMerge");
    // olive-oil-extra-virgin is a NEW row — the existing olive-oil is untouched
    const p1 = loadPart("registry-p1.json").map((r) => r.slug);
    expect(p1).not.toContain("olive-oil");
    expect(p1).toContain("olive-oil-extra-virgin");
  });
  it("REG1b adds no slug that part 1 already owns (no accidental re-own)", () => {
    const p1 = new Set(loadPart("registry-p1.json").map((r) => r.slug));
    const overlap = loadPart("registry-p2.json")
      .map((r) => r.slug)
      .filter((s) => p1.has(s));
    expect(overlap).toEqual([]);
  });
  it("REG1d adds no slug the earlier parts already own (all 71 land new)", () => {
    const earlier = new Set(
      PARTS.filter((p) => p.file !== "registry-p3.json")
        .flatMap((p) => loadPart(p.file).map((r) => r.slug)),
    );
    const overlap = loadPart("registry-p3.json")
      .map((r) => r.slug)
      .filter((s) => earlier.has(s));
    expect(overlap).toEqual([]);
  });
  it("REG1e adds no slug the earlier parts already own (all 59 land new)", () => {
    const earlier = new Set(
      PARTS.filter((p) => p.file !== "registry-p4.json")
        .flatMap((p) => loadPart(p.file).map((r) => r.slug)),
    );
    const overlap = loadPart("registry-p4.json")
      .map((r) => r.slug)
      .filter((s) => earlier.has(s));
    expect(overlap).toEqual([]);
  });
});
