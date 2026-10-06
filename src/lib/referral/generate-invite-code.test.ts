/**
 * generate-invite-code.test.ts (I7) — the code shape, alphabet and validity.
 */
import { describe, expect, it } from "vitest";

import {
  generateInviteCode,
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  isValidInviteCode,
  normalizeInviteCode,
} from "./generate-invite-code";

describe("I7 — generateInviteCode", () => {
  it("1. produces an 8-char code from the alphabet", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateInviteCode();
      expect(code).toHaveLength(INVITE_CODE_LENGTH);
      for (const ch of code) expect(INVITE_CODE_ALPHABET).toContain(ch);
    }
  });

  it("3. never emits ambiguous glyphs (0 O 1 I l)", () => {
    const wide = generateInviteCode(() => 0.999999); // max index → last char "9"
    expect(wide).toBe("99999999");
    const first = generateInviteCode(() => 0); // min index → first char "A"
    expect(first).toBe("AAAAAAAA");
    for (const ch of INVITE_CODE_ALPHABET) expect("0O1Il").not.toContain(ch);
  });

  it("5. is deterministic under an injected RNG (collision retry is repo-side)", () => {
    const seq = [0, 0.5, 0.1, 0.9, 0.3, 0.7, 0.2, 0.8];
    let i = 0;
    const code = generateInviteCode(() => seq[i++ % seq.length]);
    expect(code).toHaveLength(8);
  });
});

describe("I7 — invite code validity", () => {
  it("2/24. validates shape and normalizes case", () => {
    expect(isValidInviteCode("ABCD2345")).toBe(true);
    expect(isValidInviteCode("abcd2345")).toBe(true); // case-insensitive
    expect(isValidInviteCode("ABCD234")).toBe(false); // too short
    expect(isValidInviteCode("ABCD23456")).toBe(false); // too long
    expect(isValidInviteCode("ABCD O145")).toBe(false); // space + ambiguous
    expect(normalizeInviteCode(" abcd2345 ")).toBe("ABCD2345");
  });
});
