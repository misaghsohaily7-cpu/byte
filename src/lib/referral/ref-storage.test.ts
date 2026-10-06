/**
 * ref-storage.test.ts (I7) — the sessionStorage bridge persists/reads the code
 * and never throws on a broken storage.
 */
import { describe, expect, it } from "vitest";

import { persistReferralCode, readReferralCode, REF_STORAGE_KEY } from "./ref-storage";

const fake = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

describe("I7 — ref storage", () => {
  it("7. persists the code under the known key and reads it back", () => {
    const store = fake();
    persistReferralCode(store, "ABCD2345");
    expect(store.getItem(REF_STORAGE_KEY)).toBe("ABCD2345");
    expect(readReferralCode(store)).toBe("ABCD2345");
  });

  it("no-ops on missing storage / empty code, and swallows errors", () => {
    expect(() => persistReferralCode(null, "ABCD2345")).not.toThrow();
    expect(() => persistReferralCode(fake(), "")).not.toThrow();
    expect(readReferralCode(null)).toBeNull();
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => persistReferralCode(throwing, "ABCD2345")).not.toThrow();
    expect(readReferralCode(throwing)).toBeNull();
  });
});
