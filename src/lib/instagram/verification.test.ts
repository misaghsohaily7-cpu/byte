/**
 * verification.test.ts (I6) — the pure level / badge / proof-url rules.
 */
import { describe, expect, it } from "vitest";

import { isValidProofUrl, showVerifiedBadge, verificationLevel } from "./verification";

describe("I6 — verificationLevel", () => {
  it("3 = admin verified, 2 = existence found, 1 = format valid, 0 otherwise", () => {
    expect(verificationLevel({ isVerified: true, handleCheckResult: "blocked", instagramHandle: "chef_test" })).toBe(3);
    expect(verificationLevel({ isVerified: false, handleCheckResult: "found", instagramHandle: "chef_test" })).toBe(2);
    expect(verificationLevel({ isVerified: false, handleCheckResult: "not_found", instagramHandle: "chef_test" })).toBe(1);
    expect(verificationLevel({ isVerified: false, handleCheckResult: null, instagramHandle: "chef_test" })).toBe(1);
    expect(verificationLevel({ isVerified: false, handleCheckResult: null, instagramHandle: null })).toBe(0);
  });

  it("a handle that fails the format regex is Level 0", () => {
    expect(verificationLevel({ isVerified: false, instagramHandle: "@bad handle" })).toBe(0);
  });
});

describe("I6 — public badge rule", () => {
  it("17/18. the badge shows ONLY for admin verification (Level 3)", () => {
    expect(showVerifiedBadge(true)).toBe(true);
    expect(showVerifiedBadge(false)).toBe(false);
    expect(showVerifiedBadge(null)).toBe(false);
    expect(showVerifiedBadge(undefined)).toBe(false);
  });
});

describe("I6 — proof url", () => {
  it("24. requires a non-empty string within 500 chars", () => {
    expect(isValidProofUrl("/uploads/proof.jpg")).toBe(true);
    expect(isValidProofUrl("")).toBe(false);
    expect(isValidProofUrl("   ")).toBe(false);
    expect(isValidProofUrl(null)).toBe(false);
    expect(isValidProofUrl("x".repeat(501))).toBe(false);
  });
});
