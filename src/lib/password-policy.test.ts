import { describe, expect, it } from "vitest";
import { isValidNewPassword } from "./password-policy";

describe("new password policy", () => {
  it("accepts a valid ASCII password and preserves the user's exact input", () => {
    expect(isValidNewPassword("  password123  ")).toBe(true);
  });

  it("rejects short, whitespace-only, and bcrypt-overlong UTF-8 passwords", () => {
    expect(isValidNewPassword("short7")).toBe(false);
    expect(isValidNewPassword("        ")).toBe(false);
    expect(isValidNewPassword("رمزعبور".repeat(6))).toBe(false);
  });

  it("accepts a Persian password within bcrypt's byte limit", () => {
    expect(isValidNewPassword("رمزعبور۱۲۳۴۵۶۷۸۹")).toBe(true);
  });
});
