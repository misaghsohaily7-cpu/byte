/**
 * publish-blockers.test.ts — Rail E1: pins the publish gate as ONE pure
 * oracle shared by the standalone editor AND the unified shell header.
 * Labels are the exact strings the editor chip prints (G2 — no drift).
 */
import { describe, expect, it } from "vitest";

import {
  blockerLabels,
  calculatePublishBlockers,
  gatePublishAction,
} from "./publish-blockers";

const completeVariation = {
  formula: [
    { isFlour: true, bakersPct: 100 },
    { isFlour: false, bakersPct: 60 },
  ],
  targetPieces: 4,
  targetWeightPerPieceG: 220,
  steps: [{ text_fa: "خمیر کنید", text_en: "Knead" }, { text_fa: "پخت", text_en: "Bake" }],
};

describe("Rail E1 — calculatePublishBlockers", () => {
  it("a complete recipe (titles + selected variation) has ZERO blockers", () => {
    expect(calculatePublishBlockers({ titleFa: "نان بربری", titleEn: "Barbari", variation: completeVariation })).toEqual([]);
  });

  it("missing FA title is blocked with the exact chip label", () => {
    const b = blockerLabels(calculatePublishBlockers({ titleFa: "  ", titleEn: "Barbari", variation: completeVariation }));
    expect(b).toEqual(["FA title"]);
  });

  it("missing EN title is blocked; only its own code appears", () => {
    expect(blockerLabels(calculatePublishBlockers({ titleFa: "عنوان", titleEn: "", variation: completeVariation }))).toEqual(["EN title"]);
  });

  it("a bakery variation WITHOUT flour (zero-pct flour rows don't count) blocks", () => {
    const b = calculatePublishBlockers({
      titleFa: "x",
      titleEn: "y",
      variation: { ...completeVariation, formula: [{ isFlour: true, bakersPct: 0 }, { isFlour: false, bakersPct: 55 }] },
    });
    expect(blockerLabels(b)).toContain("≥1 flour in formula");
    expect(b.find((x) => x.code === "flour")).toBeDefined();
  });

  it("a flour row with mass but not marked isFlour does NOT satisfy the gate (mirrors the standalone criterion)", () => {
    const b = blockerLabels(calculatePublishBlockers({
      titleFa: "x",
      titleEn: "y",
      variation: { ...completeVariation, formula: [{ isFlour: false, bakersPct: 100 }] },
    }));
    expect(b).toContain("≥1 flour in formula");
  });

  it("missing target (pieces×weight) blocks; pieces=1 with a real total passes", () => {
    const missing = calculatePublishBlockers({ titleFa: "x", titleEn: "y", variation: { ...completeVariation, targetPieces: 0 } });
    expect(blockerLabels(missing)).toContain("target (pieces×weight or total)");

    const singlePiece = { ...completeVariation, targetPieces: 1, targetWeightPerPieceG: 900 };
    expect(blockerLabels(calculatePublishBlockers({ titleFa: "x", titleEn: "y", variation: singlePiece }))).not.toContain("target (pieces×weight or total)");
  });

  it("no FA or EN text step blocks", () => {
    const b = blockerLabels(calculatePublishBlockers({
      titleFa: "x",
      titleEn: "y",
      variation: { ...completeVariation, steps: [{ text_fa: "" }, { text_fa: null }] },
    }));
    expect(b).toContain("all steps need FA + EN");
  });

  it("no variation selected → every variation-level blocker (null-safe)", () => {
    const b = blockerLabels(calculatePublishBlockers({ titleFa: "", titleEn: "", variation: null }));
    expect(b).toEqual(["FA title", "EN title", "≥1 flour in formula", "target (pieces×weight or total)", "all steps need FA + EN"]);
  });

  it("multiple problems accumulate in the documented order", () => {
    const b = blockerLabels(calculatePublishBlockers({ titleFa: "", titleEn: "y", variation: { ...completeVariation, targetWeightPerPieceG: 0 } }));
    expect(b).toEqual(["FA title", "target (pieces×weight or total)"]);
  });

  it("uses servings and quantities for standard mode, not bakery targets", () => {
    const standard = {
      ...completeVariation,
      measureMode: "standard",
      targetPieces: 0,
      targetWeightPerPieceG: 0,
      formula: [{ bakersPct: 250, unit: "ml" }],
    };
    expect(calculatePublishBlockers({ titleFa: "سوپ", titleEn: "Soup", servings: 4, variation: standard })).toEqual([]);
    expect(blockerLabels(calculatePublishBlockers({ titleFa: "سوپ", titleEn: "Soup", servings: 0, variation: standard }))).toContain("servings");
  });

  it("ratio mode needs a positive scale and at least one quantity", () => {
    const ratio = { ...completeVariation, measureMode: "ratio", formula: [{ bakersPct: 2 }] };
    expect(calculatePublishBlockers({ titleFa: "x", titleEn: "y", variation: ratio })).toEqual([]);
    expect(blockerLabels(calculatePublishBlockers({ titleFa: "x", titleEn: "y", variation: { ...ratio, targetWeightPerPieceG: 0 } }))).toContain("ratio scale weight");
  });

  it("blocks publishing when any step is missing either language", () => {
    expect(blockerLabels(calculatePublishBlockers({
      titleFa: "x", titleEn: "y",
      variation: { ...completeVariation, steps: [{ text_en: "Bake until done" }] },
    }))).toContain("all steps need FA + EN");
  });
});

describe("Rail E1 — gatePublishAction (the shell button gate)", () => {
  const some = calculatePublishBlockers({ titleFa: "", titleEn: "", variation: null });

  it("PUBLISH is blocked while blockers exist", () => {
    expect(gatePublishAction("publish", some)).toBe(true);
    expect(gatePublishAction("publish", [])).toBe(false);
  });

  it("UNPUBLISH is NEVER blocked (a live-but-incomplete recipe stays pullable)", () => {
    expect(gatePublishAction("unpublish", some)).toBe(false);
  });
});
