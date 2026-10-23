import { describe, expect, it } from "vitest";
import { memberProfileHref, normalizeUsername, usernameSchema } from "./username";

describe("username identity", () => {
  it("normalizes casing and surrounding whitespace", () => {
    expect(normalizeUsername("  BYTE_Chef7 ")).toBe("byte_chef7");
    expect(usernameSchema.parse("  BYTE_Chef7 ")).toBe("byte_chef7");
  });

  it("accepts only 3–30 lowercase ASCII letters, numbers and underscores", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("a".repeat(31)).success).toBe(false);
    expect(usernameSchema.safeParse("بیته").success).toBe(false);
    expect(usernameSchema.safeParse("byte-chef").success).toBe(false);
    expect(usernameSchema.safeParse("byte_chef7").success).toBe(true);
  });

  it("creates an encoded public member path", () => {
    expect(memberProfileHref("byte_chef7")).toBe("/members/byte_chef7");
  });
});
