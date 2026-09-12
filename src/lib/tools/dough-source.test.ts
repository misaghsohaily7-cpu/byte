import { describe, expect, it } from "vitest";
import {
  DOUGH_FAMILY_MAP,
  buildRecipeHref,
  isScalableBakersVariation,
  listDoughSources,
  resolvePizzaFamilies,
  type DoughDbPayload,
} from "./dough-source";
import { PIZZA_FAMILIES } from "./dough-presets";

/** Mirrors the live DB: napoletana-pizza's three baker's-mode variations. */
const dbPayload: DoughDbPayload = {
  napoletana: {
    recipeSlug: "napoletana-pizza",
    recipeTitleFa: "پیتزای ناپولیتانا",
    recipeTitleEn: "Neapolitan Pizza",
    variations: [
      {
        variationSlug: "avpn-traditional",
        nameFa: "سنتی AVPN",
        nameEn: "AVPN Traditional",
        rows: [
          { key: "farina-00", nameFa: "آرد ۰۰", nameEn: "Flour 00", pct: 100, isFlour: true, isWater: false },
          { key: "water", nameFa: "آب", nameEn: "Water", pct: 60, isFlour: false, isWater: true },
          { key: "salt", nameFa: "نمک دریا", nameEn: "Sea Salt", pct: 2.8, isFlour: false, isWater: false },
          { key: "yeast", nameFa: "مخمر تازه", nameEn: "Fresh Yeast", pct: 0.3, isFlour: false, isWater: false },
        ],
      },
      {
        variationSlug: "65-hydration",
        nameFa: "هیدراتاسیون ۶۵٪",
        nameEn: "65% Hydration",
        rows: [
          { key: "farina-00", nameFa: "آرد ۰۰", nameEn: "Flour 00", pct: 100, isFlour: true, isWater: false },
          { key: "water", nameFa: "آب", nameEn: "Water", pct: 65, isFlour: false, isWater: true },
          { key: "salt", nameFa: "نمک دریا", nameEn: "Sea Salt", pct: 2.8, isFlour: false, isWater: false },
          { key: "yeast", nameFa: "مخمر تازه", nameEn: "Fresh Yeast", pct: 0.4, isFlour: false, isWater: false },
        ],
      },
      {
        variationSlug: "48h-cold",
        nameFa: "تخمیر سرد ۴۸ ساعته",
        nameEn: "48h Cold Fermentation",
        rows: [
          { key: "farina-00", nameFa: "آرد ۰۰", nameEn: "Flour 00", pct: 100, isFlour: true, isWater: false },
          { key: "water", nameFa: "آب", nameEn: "Water", pct: 63, isFlour: false, isWater: true },
          { key: "salt", nameFa: "نمک دریا", nameEn: "Sea Salt", pct: 2.8, isFlour: false, isWater: false },
          { key: "dry-yeast", nameFa: "مخمر خشک", nameEn: "Dry Yeast", pct: 0.12, isFlour: false, isWater: false },
        ],
      },
    ],
  },
};

describe("resolvePizzaFamilies — DB wins entirely", () => {
  it("mapped family + DB variations → variants are the DB ones, names as-is", () => {
    const families = resolvePizzaFamilies(dbPayload);
    const napoletana = families.find((f) => f.key === "napoletana")!;

    expect(napoletana.recipeSlug).toBe("napoletana-pizza");
    expect(napoletana.variants.map((v) => v.key)).toEqual([
      "avpn-traditional", "65-hydration", "48h-cold",
    ]);
    for (const variant of napoletana.variants) {
      expect(variant.source).toBe("db");
      expect(variant.variationSlug).toBe(variant.key);
    }
    // bilingual names straight from the DB (not preset labels)
    expect(napoletana.variants[1].name.en).toBe("65% Hydration");
    expect(napoletana.variants[2].name.fa).toBe("تخمیر سرد ۴۸ ساعته");
    // water percentages follow the DB rows
    const waterOf = (slug: string) =>
      napoletana.variants.find((v) => v.key === slug)!.rows.find((r) => r.isWater)!.pct;
    expect(waterOf("avpn-traditional")).toBeCloseTo(60, 6);
    expect(waterOf("65-hydration")).toBeCloseTo(65, 6);
    expect(waterOf("48h-cold")).toBeCloseTo(63, 6);
    // extra ingredient rows survive (dry yeast is not a classic key)
    expect(napoletana.variants[2].rows.map((r) => r.key)).toContain("dry-yeast");
  });

  it("flour normalization: Σflour = 200 scales to 100, proportions kept", () => {
    const payload: DoughDbPayload = {
      napoletana: {
        recipeSlug: "napoletana-pizza",
        recipeTitleFa: "پیتزای ناپولیتانا",
        recipeTitleEn: "Neapolitan Pizza",
        variations: [
          {
            variationSlug: "two-flours",
            nameFa: "دو آرد",
            nameEn: "Two Flours",
            rows: [
              { key: "farina-00", nameFa: "آرد ۰۰", nameEn: "Flour 00", pct: 120, isFlour: true, isWater: false },
              { key: "semola", nameFa: "سمولینا", nameEn: "Semolina", pct: 80, isFlour: true, isWater: false },
              { key: "water", nameFa: "آب", nameEn: "Water", pct: 62, isFlour: false, isWater: true },
            ],
          },
        ],
      },
    };
    const variant = resolvePizzaFamilies(payload).find((f) => f.key === "napoletana")!.variants[0];
    const flourSum = variant.rows.filter((r) => r.isFlour).reduce((s, r) => s + r.pct, 0);
    expect(flourSum).toBeCloseTo(100, 6);
    expect(variant.rows.find((r) => r.key === "farina-00")!.pct).toBeCloseTo(60, 6);
    expect(variant.rows.find((r) => r.key === "semola")!.pct).toBeCloseTo(40, 6);
    expect(variant.rows.find((r) => r.key === "water")!.pct).toBeCloseTo(31, 6);
  });

  it("mapped family with NO usable DB data → preset fallback (still 1 traditional variant)", () => {
    const napoletana = resolvePizzaFamilies({}).find((f) => f.key === "napoletana")!;
    expect(napoletana.recipeSlug).toBe("napoletana-pizza"); // mapped, but no live rows
    expect(napoletana.variants).toHaveLength(1);
    expect(napoletana.variants[0].source).toBe("preset");
    expect(napoletana.variants[0].rows.find((r) => r.key === "water")!.pct).toBe(62);
    expect(napoletana.variants[0].rows.find((r) => r.key === "starter")!.pct).toBe(20);
  });

  it("variations whose flour Σ ≤ 0 are dropped; all dropped → preset fallback", () => {
    const payload: DoughDbPayload = {
      napoletana: {
        recipeSlug: "napoletana-pizza",
        recipeTitleFa: "پیتزای ناپولیتانا",
        recipeTitleEn: "Neapolitan Pizza",
        variations: [
          {
            variationSlug: "no-flour",
            nameFa: "بی‌آرد",
            nameEn: "No Flour",
            rows: [{ key: "water", nameFa: "آب", nameEn: "Water", pct: 60, isFlour: false, isWater: true }],
          },
        ],
      },
    };
    const napoletana = resolvePizzaFamilies(payload).find((f) => f.key === "napoletana")!;
    expect(napoletana.variants.every((v) => v.source === "preset")).toBe(true);
  });
});

describe("resolvePizzaFamilies — preset families", () => {
  it("unmapped families keep their preset variants (sicilian → 2, starter split)", () => {
    const families = resolvePizzaFamilies(dbPayload);
    const sicilian = families.find((f) => f.key === "sicilian")!;
    expect(sicilian.recipeSlug).toBeUndefined();
    expect(sicilian.variants.map((v) => v.key)).toEqual(["no_starter", "with_starter"]);
    expect(sicilian.variants.every((v) => v.source === "preset")).toBe(true);
    expect(sicilian.variants[0].rows.find((r) => r.key === "water")!.pct).toBe(70);
    expect(sicilian.variants[1].rows.find((r) => r.key === "starter")!.pct).toBe(20);
  });

  it("resolves every family in PIZZA_FAMILIES order", () => {
    const families = resolvePizzaFamilies(dbPayload);
    expect(families.map((f) => f.key)).toEqual(PIZZA_FAMILIES.map((f) => f.key));
  });
});

describe("DOUGH_FAMILY_MAP", () => {
  it("binds exactly napoletana → napoletana-pizza; every other family is null", () => {
    for (const family of PIZZA_FAMILIES) {
      expect(DOUGH_FAMILY_MAP[family.key]).toEqual(
        family.key === "napoletana" ? "napoletana-pizza" : null,
      );
    }
  });
});

describe("buildRecipeHref", () => {
  it("db variant → deep link /recipes/{familySlug}/{variationSlug}", () => {
    const families = resolvePizzaFamilies(dbPayload);
    const napoletana = families.find((f) => f.key === "napoletana")!;
    const variant = napoletana.variants.find((v) => v.key === "65-hydration")!;
    expect(buildRecipeHref(napoletana, variant)).toBe("/recipes/napoletana-pizza/65-hydration");
  });

  it("preset variant → null (even in a mapped family without live data)", () => {
    const families = resolvePizzaFamilies({});
    const napoletana = families.find((f) => f.key === "napoletana")!;
    expect(buildRecipeHref(napoletana, napoletana.variants[0])).toBeNull();
    const sicilian = families.find((f) => f.key === "sicilian")!;
    expect(buildRecipeHref(sicilian, sicilian.variants[0])).toBeNull();
  });
});

describe("listDoughSources — family granularity", () => {
  it("reports each family's variants with their source", () => {
    const report = listDoughSources(dbPayload);
    expect(report).toHaveLength(PIZZA_FAMILIES.length);
    const napoletana = report.find((r) => r.key === "napoletana")!;
    expect(napoletana.recipeSlug).toBe("napoletana-pizza");
    expect(napoletana.variants).toEqual([
      { key: "avpn-traditional", source: "db" },
      { key: "65-hydration", source: "db" },
      { key: "48h-cold", source: "db" },
    ]);
    const sicilian = report.find((r) => r.key === "sicilian")!;
    expect(sicilian.recipeSlug).toBeUndefined();
    expect(sicilian.variants.every((v) => v.source === "preset")).toBe(true);
  });

  it("empty payload → every variant is preset", () => {
    const report = listDoughSources();
    expect(report.every((f) => f.variants.every((v) => v.source === "preset"))).toBe(true);
  });
});

describe("isScalableBakersVariation (the non-bakers gate)", () => {
  it("baker's mode (no measure_mode) with a positive flour row → true", () => {
    expect(
      isScalableBakersVariation({
        formula: { items: [{ ingredient: "flour", bakers_pct: 100, is_flour: true }] },
      }),
    ).toBe(true);
  });

  it("standard / ratio measure modes → false", () => {
    const items = [{ ingredient: "flour", bakers_pct: 100, is_flour: true }];
    expect(isScalableBakersVariation({ measure_mode: "standard", formula: { items } })).toBe(false);
    expect(isScalableBakersVariation({ measure_mode: "ratio", formula: { items } })).toBe(false);
  });

  it("empty formula or no positive flour row → false", () => {
    expect(isScalableBakersVariation({ formula: { items: [] } })).toBe(false);
    expect(isScalableBakersVariation({ formula: null })).toBe(false);
    expect(
      isScalableBakersVariation({
        formula: { items: [{ ingredient: "water", bakers_pct: 60 }] },
      }),
    ).toBe(false);
  });
});
