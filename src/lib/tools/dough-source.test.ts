import { describe, expect, it } from "vitest";
import {
  DOUGH_SOURCE_MAP,
  isScalableBakersVariation,
  listDoughSources,
  resolvePizzaDoughs,
  type DoughDbPayload,
} from "./dough-source";
import { PIZZA_DOUGHS } from "./dough-presets";

/** DB payload with the AVPN variation: TWO flour rows (Σ 200 → normalized 100),
 *  water, salt and an EXTRA ingredient (milk) that must survive resolution. */
const avpnPayload: DoughDbPayload = {
  napoletana: {
    recipeSlug: "napoletana-pizza",
    variationNameFa: "AVPN سنتی",
    variationNameEn: "AVPN Traditional",
    rows: [
      { key: "farina-00", nameFa: "آرد ۰۰", nameEn: "Flour 00", pct: 120, isFlour: true, isWater: false },
      { key: "semola", nameFa: "سمولینا", nameEn: "Semolina", pct: 80, isFlour: true, isWater: false },
      { key: "water", nameFa: "آب", nameEn: "Water", pct: 62, isFlour: false, isWater: true },
      { key: "salt", nameFa: "نمک", nameEn: "Salt", pct: 2, isFlour: false, isWater: false },
      { key: "milk", nameFa: "شیر", nameEn: "Milk", pct: 4, isFlour: false, isWater: false },
    ],
  },
};

describe("resolvePizzaDoughs", () => {
  it("mapped + DB variation → source db, DB rows (extras kept), bilingual names", () => {
    const result = resolvePizzaDoughs(avpnPayload);
    const napoletana = result.find((d) => d.key === "napoletana")!;

    expect(napoletana.source).toBe("db");
    expect(napoletana.recipeSlug).toBe("napoletana-pizza");
    expect(napoletana.variationNameFa).toBe("AVPN سنتی");
    expect(napoletana.variationNameEn).toBe("AVPN Traditional");
    // ALL rows kept — including the extra milk row
    expect(napoletana.rows.map((r) => r.key)).toEqual([
      "farina-00", "semola", "water", "salt", "milk",
    ]);
    // names come from the DB rows, bilingual
    const milk = napoletana.rows.find((r) => r.key === "milk")!;
    expect(milk.nameFa).toBe("شیر");
    expect(milk.nameEn).toBe("Milk");
  });

  it("normalizes Σ flour = 200 to the 100 scale, keeping proportions", () => {
    const napoletana = resolvePizzaDoughs(avpnPayload).find((d) => d.key === "napoletana")!;
    const flourSum = napoletana.rows.filter((r) => r.isFlour).reduce((s, r) => s + r.pct, 0);
    expect(flourSum).toBeCloseTo(100, 6);
    const farina = napoletana.rows.find((r) => r.key === "farina-00")!;
    const semola = napoletana.rows.find((r) => r.key === "semola")!;
    expect(farina.pct).toBeCloseTo(60, 6); // 120 × (100/200)
    expect(semola.pct).toBeCloseTo(40, 6); // 80 × (100/200)
    // water scaled the same way: 62 × 0.5
    expect(napoletana.rows.find((r) => r.key === "water")!.pct).toBeCloseTo(31, 6);
  });

  it("mapped preset + missing DB variation → preset fallback", () => {
    const result = resolvePizzaDoughs({});
    const napoletana = result.find((d) => d.key === "napoletana")!;
    expect(napoletana.source).toBe("preset");
    // falls back to the static preset rows (water 62, starter 20 …)
    expect(napoletana.rows.find((r) => r.key === "water")!.pct).toBe(62);
    expect(napoletana.rows.find((r) => r.key === "starter")!.pct).toBe(20);
    // the preset's own recipe link survives (full-recipe CTA)
    expect(napoletana.recipeSlug).toBe("napoletana-pizza");
  });

  it("unmapped preset ignores any DB payload → preset", () => {
    const result = resolvePizzaDoughs({
      romana: {
        recipeSlug: "napoletana-pizza",
        variationNameFa: "ناموجود در واقعیت",
        variationNameEn: "Not really",
        rows: [
          { key: "flour", nameFa: "آرد", nameEn: "Flour", pct: 100, isFlour: true, isWater: false },
        ],
      },
    });
    const romana = result.find((d) => d.key === "romana")!;
    expect(romana.source).toBe("preset");
    expect(romana.rows.find((r) => r.key === "water")!.pct).toBe(66); // romana preset water
  });

  it("resolves every preset key in PIZZA_DOUGHS order", () => {
    const result = resolvePizzaDoughs(avpnPayload);
    expect(result.map((d) => d.key)).toEqual(PIZZA_DOUGHS.map((p) => p.key));
  });
});

describe("DOUGH_SOURCE_MAP", () => {
  it("binds exactly napoletana → napoletana-pizza/avpn-traditional; every other key is null", () => {
    for (const preset of PIZZA_DOUGHS) {
      expect(DOUGH_SOURCE_MAP[preset.key]).toEqual(
        preset.key === "napoletana"
          ? { recipeSlug: "napoletana-pizza", variationSlug: "avpn-traditional" }
          : null,
      );
    }
  });
});

describe("listDoughSources", () => {
  it("summarizes the same resolution with the payload", () => {
    const report = listDoughSources(avpnPayload);
    expect(report).toHaveLength(PIZZA_DOUGHS.length);
    expect(report.find((r) => r.key === "napoletana")).toEqual({
      key: "napoletana",
      source: "db",
      recipeSlug: "napoletana-pizza",
    });
    expect(report.find((r) => r.key === "romana")?.source).toBe("preset");
  });

  it("empty payload → every source is preset", () => {
    const report = listDoughSources();
    expect(report.every((r) => r.source === "preset")).toBe(true);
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
