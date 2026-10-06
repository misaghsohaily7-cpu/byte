/**
 * referral-tiers.test.ts (I7) — cumulative tier thresholds (5/10/25).
 */
import { describe, expect, it } from "vitest";

import { nextTier, referralTier, TIER_LABEL } from "./referral-tiers";

describe("I7 — referralTier", () => {
  it("17/22/23/24. maps cumulative successful referrals to tiers", () => {
    expect(referralTier(0)).toBe("none");
    expect(referralTier(4)).toBe("none");
    expect(referralTier(5)).toBe("community_builder");
    expect(referralTier(9)).toBe("community_builder");
    expect(referralTier(10)).toBe("top_creator");
    expect(referralTier(24)).toBe("top_creator");
    expect(referralTier(25)).toBe("platform_ambassador");
    expect(referralTier(100)).toBe("platform_ambassador");
  });

  it("labels are non-empty for earned tiers", () => {
    expect(TIER_LABEL.community_builder).toBe("Community Builder");
    expect(TIER_LABEL.top_creator).toBe("Top Creator");
    expect(TIER_LABEL.platform_ambassador).toBe("Platform Ambassador");
    expect(TIER_LABEL.none).toBe("");
  });

  it("nextTier reports the next milestone + remaining", () => {
    expect(nextTier(0)).toEqual({ tier: "community_builder", remaining: 5 });
    expect(nextTier(6)).toEqual({ tier: "top_creator", remaining: 4 });
    expect(nextTier(25)).toBeNull();
  });
});
