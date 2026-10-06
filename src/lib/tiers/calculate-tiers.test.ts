/**
 * calculate-tiers.test.ts (I8) — the PURE tier decision + grace planner.
 */
import { describe, expect, it } from "vitest";

import { calculateTier, planTierChange, GRACE_DAYS } from "./calculate-tiers";
import type { TierSignals } from "./tier-types";

const s = (over: Partial<TierSignals> = {}): TierSignals => ({
  recipeCount: 0,
  totalViews: 0,
  isVerified: false,
  recent30: 0,
  recent90: 0,
  accountAgeDays: 0,
  ...over,
});

describe("I8 — calculateTier", () => {
  it("1/27. no recipes/views → bronze", () => {
    expect(calculateTier(s())).toBe("bronze");
  });
  it("2. 5 recipes + 1000 views → silver", () => {
    expect(calculateTier(s({ recipeCount: 5, totalViews: 1000 }))).toBe("silver");
  });
  it("3. 4 recipes → bronze", () => {
    expect(calculateTier(s({ recipeCount: 4, totalViews: 1000 }))).toBe("bronze");
  });
  it("4. 5 recipes + 999 views → bronze", () => {
    expect(calculateTier(s({ recipeCount: 5, totalViews: 999 }))).toBe("bronze");
  });
  it("5. 15 + 10k + verified + active → gold", () => {
    expect(calculateTier(s({ recipeCount: 15, totalViews: 10_000, isVerified: true, recent30: 1 }))).toBe("gold");
  });
  it("6/30. gold needs verified → not verified falls to silver", () => {
    expect(calculateTier(s({ recipeCount: 15, totalViews: 10_000, isVerified: false, recent30: 1 }))).toBe("silver");
  });
  it("7/11-ish. gold needs recent activity → 0 recent falls to silver", () => {
    expect(calculateTier(s({ recipeCount: 15, totalViews: 10_000, isVerified: true, recent30: 0 }))).toBe("silver");
  });
  it("8. 30 + 50k + verified + 3/90d + 90d old → platinum", () => {
    expect(
      calculateTier(s({ recipeCount: 30, totalViews: 50_000, isVerified: true, recent30: 1, recent90: 3, accountAgeDays: 90 })),
    ).toBe("platinum");
  });
  it("9. 29 recipes → gold (not platinum)", () => {
    expect(
      calculateTier(s({ recipeCount: 29, totalViews: 50_000, isVerified: true, recent30: 1, recent90: 3, accountAgeDays: 100 })),
    ).toBe("gold");
  });
  it("10. 30 recipes + 49k views → gold", () => {
    expect(
      calculateTier(s({ recipeCount: 30, totalViews: 49_000, isVerified: true, recent30: 1, recent90: 3, accountAgeDays: 100 })),
    ).toBe("gold");
  });
  it("platinum also needs 3 recent-in-90 AND account age", () => {
    expect(
      calculateTier(s({ recipeCount: 30, totalViews: 50_000, isVerified: true, recent30: 1, recent90: 2, accountAgeDays: 100 })),
    ).toBe("gold");
    expect(
      calculateTier(s({ recipeCount: 30, totalViews: 50_000, isVerified: true, recent30: 1, recent90: 3, accountAgeDays: 89 })),
    ).toBe("gold");
  });
});

describe("I8 — planTierChange (grace) + floors", () => {
  const now = new Date("2026-06-01T00:00:00.000Z");

  it("11. gold → silver downgrades once the grace has ELAPSED", () => {
    const plan = planTierChange({
      current: "gold",
      computed: "silver",
      graceUntil: new Date("2026-05-01T00:00:00.000Z"),
      now,
    });
    expect(plan.action).toBe("downgrade");
    expect(plan.tier).toBe("silver");
    expect(plan.graceUntil).toBeNull();
  });

  it("12. staying eligible → no change", () => {
    expect(planTierChange({ current: "gold", computed: "gold", graceUntil: null, now }).action).toBe("none");
  });

  it("no immediate downgrade: first detection STARTS a 30-day grace (keeps the tier)", () => {
    const plan = planTierChange({ current: "gold", computed: "silver", graceUntil: null, now });
    expect(plan.action).toBe("start_grace");
    expect(plan.tier).toBe("gold");
    expect(plan.graceUntil).toEqual(new Date(now.getTime() + GRACE_DAYS * 86_400_000));
  });

  it("while the grace is active it HOLDS the tier", () => {
    const plan = planTierChange({
      current: "gold",
      computed: "silver",
      graceUntil: new Date(now.getTime() + 10 * 86_400_000),
      now,
    });
    expect(plan.action).toBe("hold");
    expect(plan.tier).toBe("gold");
  });

  it("13. never drops below bronze; upgrades are immediate", () => {
    expect(planTierChange({ current: "bronze", computed: "bronze", graceUntil: null, now }).action).toBe("none");
    const up = planTierChange({ current: "silver", computed: "gold", graceUntil: null, now });
    expect(up.action).toBe("upgrade");
    expect(up.tier).toBe("gold");
  });
});
