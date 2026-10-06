/**
 * tier-types.test.ts (I8) — ranks, guards, benefit checklist + next tier.
 */
import { describe, expect, it } from "vitest";

import {
  isActivityTier,
  nextActivityTier,
  tierProgress,
  tierRank,
  TIER_BENEFITS,
  TIER_CONFIG,
  type TierSignals,
} from "./tier-types";

const signals: TierSignals = {
  recipeCount: 18,
  totalViews: 23_000,
  isVerified: true,
  recent30: 1,
  recent90: 3,
  accountAgeDays: 200,
};

describe("I8 — tier-types", () => {
  it("order + guards are consistent", () => {
    expect(tierRank("bronze")).toBe(0);
    expect(tierRank("platinum")).toBe(3);
    expect(isActivityTier("gold")).toBe(true);
    expect(isActivityTier("diamond")).toBe(false);
    expect(isActivityTier(null)).toBe(false);
  });

  it("every tier has a label, icon and non-empty benefits", () => {
    for (const t of ["bronze", "silver", "gold", "platinum"] as const) {
      expect(TIER_CONFIG[t].label).toBeTruthy();
      expect(TIER_CONFIG[t].icon).toBeTruthy();
      expect(TIER_BENEFITS[t].length).toBeGreaterThan(0);
    }
  });

  it("18. progress lists each requirement with met flags", () => {
    const toGold = tierProgress({ ...signals, recipeCount: 12, totalViews: 9_000 }, "gold");
    expect(toGold.map((r) => r.key)).toEqual(["recipes", "views", "verified", "recent"]);
    const byKey = Object.fromEntries(toGold.map((r) => [r.key, r.met]));
    expect(byKey.recipes).toBe(false); // 12 < 15
    expect(byKey.views).toBe(false); // 9k < 10k
    expect(byKey.verified).toBe(true);
    expect(byKey.recent).toBe(true);

    const toPlatinum = tierProgress(signals, "platinum");
    expect(toPlatinum.find((r) => r.key === "recipes")?.met).toBe(false); // 18 < 30
  });

  it("nextActivityTier climbs bronze→silver→gold→platinum→null", () => {
    expect(nextActivityTier("bronze")).toBe("silver");
    expect(nextActivityTier("silver")).toBe("gold");
    expect(nextActivityTier("gold")).toBe("platinum");
    expect(nextActivityTier("platinum")).toBeNull();
  });
});
