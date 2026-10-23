import { describe, expect, it } from "vitest";
import { approvalBadgeCount } from "./admin-approval-badges";

describe("admin moderation badge destinations", () => {
  it("keeps partner applications out of the product and recipe approvals count", () => {
    const counts = { partners: 1, products: 0, recipes: 0 };
    expect(approvalBadgeCount("approvals", counts)).toBe(0);
    expect(approvalBadgeCount("partners", counts)).toBe(1);
  });

  it("combines pending products and recipes for Approvals", () => {
    expect(approvalBadgeCount("approvals", { partners: 3, products: 2, recipes: 4 })).toBe(6);
  });

  it("treats unavailable counts as empty", () => {
    expect(approvalBadgeCount("approvals", null)).toBe(0);
    expect(approvalBadgeCount("partners", undefined)).toBe(0);
  });
});
