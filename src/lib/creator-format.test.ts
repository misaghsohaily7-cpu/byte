/**
 * creator-format.test.ts (I3) — follower formatting + meta truncation.
 */
import { describe, expect, it } from "vitest";

import { formatFollowers, truncateMeta, formatCount, showViewCount } from "./creator-format";

describe("I3 — formatFollowers", () => {
  it("formats Instagram-style counts", () => {
    expect(formatFollowers(0)).toBe("0");
    expect(formatFollowers(999)).toBe("999");
    expect(formatFollowers(1000)).toBe("1K");
    expect(formatFollowers(12345)).toBe("12.3K");
    expect(formatFollowers(50000)).toBe("50K");
    expect(formatFollowers(1200000)).toBe("1.2M");
  });

  it("unknown/negative → null (never fabricates 0)", () => {
    expect(formatFollowers(null)).toBeNull();
    expect(formatFollowers(undefined)).toBeNull();
    expect(formatFollowers(-5)).toBeNull();
    expect(formatFollowers(Number.NaN)).toBeNull();
  });
});

describe("I3 — truncateMeta", () => {
  it("leaves short text untouched", () => {
    expect(truncateMeta("short bio")).toBe("short bio");
  });
  it("caps at 160 + ellipsis without cutting mid-word", () => {
    const text = "سرآشپز و تولیدکننده محتوای غذایی ".repeat(20);
    const out = truncateMeta(text, 160);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith("…")).toBe(true);
  });
  it("handles null", () => {
    expect(truncateMeta(null)).toBe("");
  });
});

describe("I4 — formatCount + showViewCount", () => {
  it("20. groups thousands with locale separators (Latin digits)", () => {
    expect(formatCount(12458)).toBe("12,458");
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1234567)).toBe("1,234,567");
    expect(formatCount(null)).toBe("0");
  });

  it("24. a positive influencer view count renders", () => {
    expect(showViewCount(2341)).toBe(true);
  });

  it("26. zero views render nothing", () => {
    expect(showViewCount(0)).toBe(false);
  });

  it("25. a null count (non-influencer / untracked) renders nothing", () => {
    expect(showViewCount(null)).toBe(false);
    expect(showViewCount(undefined)).toBe(false);
  });
});
