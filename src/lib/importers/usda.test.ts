/**
 * usda.test.ts — ONT3a pure-parser contract (no network, no DB).
 *
 * The parser, matcher and cache-key rules are imported from the staging
 * script itself (one implementation — the test can never agree with a buggy
 * copy, the same pattern as registry-seed.test.ts). Fixtures mirror the two
 * payload shapes FoodData Central actually returns (details-nested vs
 * search-flat), so what the parser accepts is exactly what the API sends.
 */
import { describe, expect, it } from "vitest";
import {
  NUTRIENT_MAP,
  cacheFileFor,
  loadEnv,
  matchQualityOf,
  parseEnvText,
  parseNutrients,
  pickBestMatch,
  searchCacheFileFor,
} from "../../../prisma/import-usda.mjs";

/* details payload: rows NEST the nutrient and carry `amount` */
const DETAILS_FOOD = {
  fdcId: 171515,
  description: "Chicken breast tenders, breaded, uncooked",
  dataType: "SR Legacy",
  foodNutrients: [
    { type: "FoodNutrient", nutrient: { id: 2045, name: "Proximates", unitName: "g" } }, // header row: no amount
    { type: "FoodNutrient", nutrient: { id: 1008, name: "Energy", unitName: "kcal" }, amount: 263 },
    { type: "FoodNutrient", nutrient: { id: 1003, name: "Protein", unitName: "g" }, amount: 14.73 },
    { type: "FoodNutrient", nutrient: { id: 1004, name: "Total lipid (fat)", unitName: "g" }, amount: 15.75 },
    { type: "FoodNutrient", nutrient: { id: 1005, name: "Carbohydrate, by difference", unitName: "g" }, amount: 15.01 },
    { type: "FoodNutrient", nutrient: { id: 1079, name: "Fiber, total dietary", unitName: "g" }, amount: 1.1 },
    { type: "FoodNutrient", nutrient: { id: 1089, name: "Iron, Fe", unitName: "mg" }, amount: 1.11 }, // not in the panel
  ],
};

/* search payload: rows are FLAT and carry `value` */
const SEARCH_FOOD = {
  fdcId: 171515,
  description: "Chicken breast tenders, breaded, uncooked",
  foodNutrients: [
    { nutrientId: 1008, nutrientName: "Energy", unitName: "KCAL", value: 263 },
    { nutrientId: 1003, nutrientName: "Protein", unitName: "G", value: 14.7 },
    { nutrientId: 1004, nutrientName: "Total lipid (fat)", unitName: "G", value: 15.8 },
    { nutrientId: 1005, nutrientName: "Carbohydrate, by difference", unitName: "G", value: 15 },
    { nutrientId: 1079, nutrientName: "Fiber, total dietary", unitName: "G", value: 1.1 },
  ],
};

describe("ONT3a — parseNutrients handles both payload shapes", () => {
  it("details-nested rows: the full five-value panel", () => {
    expect(parseNutrients(DETAILS_FOOD)).toEqual({
      kcal: 263,
      protein: 14.73,
      carbs: 15.01,
      fat: 15.75,
      fiber: 1.1,
    });
  });
  it("search-flat rows map to the same panel (the fallback path agrees)", () => {
    expect(parseNutrients(SEARCH_FOOD)).toEqual({
      kcal: 263,
      protein: 14.7,
      carbs: 15,
      fat: 15.8,
      fiber: 1.1,
    });
  });
  it("partial profile: a missing nutrient is null, never 0 (G1)", () => {
    const partial = {
      foodNutrients: [
        { nutrient: { id: 1008, unitName: "kcal" }, amount: 332 },
        { nutrient: { id: 1003, unitName: "g" }, amount: 13.2 },
        // fiber (1079) absent entirely
      ],
    };
    expect(parseNutrients(partial)).toEqual({
      kcal: 332,
      protein: 13.2,
      carbs: null,
      fat: null,
      fiber: null,
    });
  });
  it("Foundation energy prefers Atwater specific, then general; it does not guess from kJ", () => {
    expect(parseNutrients({
      foodNutrients: [
        { nutrient: { id: 2047, unitName: "kcal" }, amount: 357.0648 },
        { nutrient: { id: 2048, unitName: "kcal" }, amount: 365.610744 },
      ],
    }).kcal).toBe(365.610744);
    expect(parseNutrients({
      foodNutrients: [{ nutrient: { id: 2047, unitName: "kcal" }, amount: 357.0648 }],
    }).kcal).toBe(357.0648);
  });
  it("empty foodNutrients → every panel key null", () => {
    expect(parseNutrients({ fdcId: 1, foodNutrients: [] })).toEqual({
      kcal: null,
      protein: null,
      carbs: null,
      fat: null,
      fiber: null,
    });
    expect(parseNutrients({})).toEqual({
      kcal: null,
      protein: null,
      carbs: null,
      fat: null,
      fiber: null,
    });
  });
  it("a present nutrient with no amount (proximate header) is skipped → null", () => {
    const out = parseNutrients({
      foodNutrients: [
        { nutrient: { id: 2045, name: "Proximates", unitName: "g" } },
        { nutrient: { id: 1008, unitName: "kcal" } }, // no amount at all
      ],
    });
    expect(out.kcal).toBeNull();
  });
  it("is unit-aware: mg → g (÷1000), g passes through", () => {
    const out = parseNutrients({
      foodNutrients: [
        { nutrient: { id: 1003, unitName: "MG" }, amount: 5000 },
        { nutrient: { id: 1008, unitName: "kcal" }, amount: 40 },
      ],
    });
    expect(out.protein).toBe(5);
    expect(out.kcal).toBe(40);
  });
  it("energy in a non-kcal unit is NOT converted (no invented math, G1)", () => {
    const out = parseNutrients({
      foodNutrients: [{ nutrient: { id: 1008, unitName: "kJ" }, amount: 1100 }],
    });
    expect(out.kcal).toBeNull();
  });
  it("nutrients outside the five-id panel are ignored", () => {
    expect(parseNutrients(DETAILS_FOOD).fat).toBe(15.75);
    // iron (1089) was in the payload but never enters the panel
    expect(NUTRIENT_MAP[1089]).toBeUndefined();
  });
  it("the panel maps exactly the five canonical FDC ids", () => {
    expect(NUTRIENT_MAP).toEqual({
      1008: "kcal",
      1003: "protein",
      1005: "carbs",
      1004: "fat",
      1079: "fiber",
    });
  });
});

describe("ONT3a — best-match selection", () => {
  const foods = [
    { fdcId: 1, description: "Chicken, stewed" }, // close (ranked first by the API)
    { fdcId: 2, description: "Chicken Breast" }, // exact
    { fdcId: 3, description: "Chicken soup" },
  ];
  it("an EXACT description beats the API's own first hit", () => {
    const best = pickBestMatch(foods, "chicken breast");
    expect(best.fdcId).toBe(2);
    expect(matchQualityOf(foods, "chicken breast")).toBe("exact");
  });
  it("no exact → the first hit (the API's relevance order)", () => {
    expect(pickBestMatch(foods, "chicken").fdcId).toBe(1);
    expect(matchQualityOf(foods, "chicken")).toBe("close");
  });
  it("zero hits → null + 'none'", () => {
    expect(pickBestMatch([], "anything")).toBeNull();
    expect(pickBestMatch(null, "anything")).toBeNull();
    expect(matchQualityOf([], "anything")).toBe("none");
    expect(matchQualityOf(null, "anything")).toBe("none");
  });
  it("matching is case- and whitespace-insensitive", () => {
    expect(matchQualityOf(foods, "  CHICKEN BREAST  ")).toBe("exact");
  });
});

describe("ONT3a — cache keys are stable (a re-run hits the file)", () => {
  it("the details cache path is a pure function of fdcId", () => {
    expect(cacheFileFor(171515)).toBe("usda-171515.json");
    expect(cacheFileFor(171515)).toBe(cacheFileFor(171515));
  });
  it("the search cache path is a pure function of slug", () => {
    expect(searchCacheFileFor("milk-whole-pasteurized")).toBe("search-milk-whole-pasteurized.json");
  });
});

describe("ONT3a — env parsing without a dep", () => {
  it("the live .env parses (key present, value never asserted here)", () => {
    const env = loadEnv();
    expect(env.DATABASE_URL).toBeTruthy();
    // the ONT3a key is present (masked — the value is never printed or pinned)
    expect(typeof env.USDA_FDC_KEY).toBe("string");
    expect(env.USDA_FDC_KEY!.length).toBeGreaterThan(0);
  });
  it("parseEnvText: skips blanks and comments, keeps values verbatim", () => {
    expect(
      parseEnvText([
        "# a comment",
        "",
        "   ",
        "PLAIN=value",
        "SPACED =   spaced value   ",
      ].join("\n")),
    ).toEqual({ PLAIN: "value", SPACED: "spaced value" });
  });
  it("parseEnvText: strips one pair of surrounding quotes (Prisma would reject a literal quote)", () => {
    expect(parseEnvText('URL="postgresql://host/db"').URL).toBe("postgresql://host/db");
    expect(parseEnvText("SINGLE='quoted'").SINGLE).toBe("quoted");
    // a value that is just one quote char is left alone (nothing to pair)
    expect(parseEnvText('WEIRD="').WEIRD).toBe('"');
    // unbalanced quotes are preserved verbatim — no guessing
    expect(parseEnvText('KEEP="unbalanced').KEEP).toBe('"unbalanced');
  });
});
