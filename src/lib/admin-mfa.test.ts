import { describe, expect, it } from "vitest";
import { decryptTotpSecret, encryptTotpSecret, generateRecoveryCodes, generateTotpSecret, createTotpCode, hashRecoveryCode, verifyTotpCode } from "./admin-mfa";

describe("admin TOTP and recovery primitives", () => {
  it("round-trips an encrypted random secret and uses fresh IVs", () => {
    const secret = generateTotpSecret();
    const first = encryptTotpSecret(secret);
    const second = encryptTotpSecret(secret);
    expect(decryptTotpSecret(first)).toBe(secret);
    expect(first).not.toBe(second);
    expect(first).not.toContain(secret);
  });

  it("verifies a current and adjacent-step TOTP but rejects malformed or replayed steps", () => {
    const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotpCode(secret, createTotpCode(secret, step), now)).toBe(step);
    expect(verifyTotpCode(secret, createTotpCode(secret, step - 1), now)).toBe(step - 1);
    expect(verifyTotpCode(secret, createTotpCode(secret, step), now, step)).toBeNull();
    expect(verifyTotpCode(secret, "123", now)).toBeNull();
  });

  it("creates high-entropy one-time recovery values and normalized hashes", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(hashRecoveryCode(codes[0])).toBe(hashRecoveryCode(codes[0].toLowerCase()));
    expect(hashRecoveryCode(codes[0])).not.toBe(codes[0]);
  });
});
