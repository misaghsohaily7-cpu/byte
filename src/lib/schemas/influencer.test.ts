/**
 * influencer.test.ts (I1) — the PURE Instagram handle + bio rules.
 */
import { describe, expect, it } from "vitest";

import {
  influencerProfileSchema,
  instagramHandleSchema,
  isValidHandle,
  normalizeHandleInput,
} from "./influencer";

describe("I1 — instagramHandleSchema", () => {
  it("5. accepts alphanumeric, dot and underscore handles (1–30)", () => {
    expect(instagramHandleSchema.parse("chef_ali")).toBe("chef_ali");
    expect(instagramHandleSchema.parse("chef.ali")).toBe("chef.ali");
    expect(instagramHandleSchema.parse("a")).toBe("a");
    expect(instagramHandleSchema.parse("a".repeat(30))).toBe("a".repeat(30));
  });

  it("4. rejects @, spaces, hyphens, >30 chars", () => {
    expect(instagramHandleSchema.safeParse("@chef").success).toBe(false);
    expect(instagramHandleSchema.safeParse("chef ali").success).toBe(false);
    expect(instagramHandleSchema.safeParse("chef-ali").success).toBe(false);
    expect(instagramHandleSchema.safeParse("chef!ali").success).toBe(false);
    expect(instagramHandleSchema.safeParse("a".repeat(31)).success).toBe(false);
  });

  it("normalizes to lowercase and collapses empty to null", () => {
    expect(instagramHandleSchema.parse("Chef.Ali")).toBe("chef.ali");
    expect(instagramHandleSchema.parse("  CHEF_ALI  ")).toBe("chef_ali");
    expect(instagramHandleSchema.parse("")).toBe(null);
    expect(instagramHandleSchema.parse("   ")).toBe(null);
  });

  it("isValidHandle mirrors the regex (client + server share it)", () => {
    expect(isValidHandle("chef_ali")).toBe(true);
    expect(isValidHandle(" a.b ")).toBe(true);
    expect(isValidHandle("@chef")).toBe(false);
    expect(isValidHandle("a".repeat(31))).toBe(false);
  });

  it("normalizeHandleInput strips @/invalid chars and caps at 30", () => {
    expect(normalizeHandleInput("@Chef_Ali")).toBe("chef_ali");
    expect(normalizeHandleInput("Chef Ali!")).toBe("chefali");
    expect(normalizeHandleInput("a".repeat(40))).toHaveLength(30);
  });
});

describe("I1 — influencerProfileSchema", () => {
  it("6. caps bilingual bios at 500 chars", () => {
    expect(influencerProfileSchema.safeParse({ bioFa: "x".repeat(500) }).success).toBe(true);
    expect(influencerProfileSchema.safeParse({ bioFa: "x".repeat(501) }).success).toBe(false);
    expect(influencerProfileSchema.safeParse({ bioEn: "x".repeat(501) }).success).toBe(false);
  });

  it("accepts a full profile and normalizes the handle", () => {
    const parsed = influencerProfileSchema.parse({
      instagramHandle: "Chef_Test",
      instagramFollowers: 50000,
      bioEn: "Chef and food content creator",
      specialty: "cooking",
      isVerified: true,
    });
    expect(parsed.instagramHandle).toBe("chef_test");
    expect(parsed.specialty).toBe("cooking");
    expect(parsed.isVerified).toBe(true);
  });

  it("omitting isVerified leaves it undefined (never force-writes false)", () => {
    expect(influencerProfileSchema.parse({}).isVerified).toBeUndefined();
  });
});
