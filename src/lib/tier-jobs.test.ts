import { describe, expect, it } from "vitest";
import { calculateTier, planTierChange, totalCreatorViews } from "../../scripts/lib/tiers.mjs";

const now = new Date("2026-10-22T12:00:00.000Z");

describe("scheduled creator tier rules", () => {
  it("keeps the established thresholds for silver, gold, and platinum", () => {
    expect(calculateTier({ recipeCount: 5, totalViews: 1_000, isVerified: false, recent30: 0, recent90: 0, accountAgeDays: 1 })).toBe("silver");
    expect(calculateTier({ recipeCount: 15, totalViews: 10_000, isVerified: true, recent30: 1, recent90: 1, accountAgeDays: 30 })).toBe("gold");
    expect(calculateTier({ recipeCount: 30, totalViews: 50_000, isVerified: true, recent30: 1, recent90: 3, accountAgeDays: 90 })).toBe("platinum");
  });

  it("starts and honors a 30-day downgrade grace, and clears it on recovery", () => {
    const start = planTierChange({ current: "gold", computed: "silver", graceUntil: null, now });
    expect(start).toEqual({ action: "start_grace", tier: "gold", graceUntil: new Date("2026-11-21T12:00:00.000Z") });
    expect(planTierChange({ current: "gold", computed: "silver", graceUntil: start.graceUntil, now })).toEqual({ action: "hold", tier: "gold", graceUntil: start.graceUntil });
    expect(planTierChange({ current: "gold", computed: "gold", graceUntil: start.graceUntil, now })).toEqual({ action: "none", tier: "gold", graceUntil: null });
  });

  it("adds only unrolled views to daily totals", () => {
    expect(totalCreatorViews(2_400, 75)).toBe(2_475);
    expect(totalCreatorViews(null, "12")).toBe(12);
  });
});
