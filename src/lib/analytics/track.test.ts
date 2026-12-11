/**
 * track.test.ts (I4) — pure analytics primitives: referrer parsing, UTC day
 * parts, the rotating session hash, header IP extraction, type guard.
 */
import { describe, expect, it } from "vitest";

import {
  clientIpFromHeaders,
  dailySessionHash,
  isAnalyticsEntityType,
  parseReferrerDomain,
  utcDateKey,
  utcDayParts,
} from "./track";

describe("I4 — parseReferrerDomain", () => {
  it("8. reduces a referrer to its top-level domain", () => {
    expect(parseReferrerDomain("https://www.instagram.com/p/abc")).toBe("instagram.com");
    expect(parseReferrerDomain("https://google.com/search?q=x")).toBe("google.com");
    expect(parseReferrerDomain("https://m.facebook.com/")).toBe("facebook.com");
  });

  it("empty / invalid → direct", () => {
    expect(parseReferrerDomain(null)).toBe("direct");
    expect(parseReferrerDomain("")).toBe("direct");
    expect(parseReferrerDomain("not a url")).toBe("direct");
  });

  it("the site's own host is direct (internal navigation)", () => {
    expect(parseReferrerDomain("https://byte.food/recipes/x", "byte.food")).toBe("direct");
    expect(parseReferrerDomain("https://www.byte.food/x", "byte.food")).toBe("direct");
  });
});

describe("I4 — day parts + session hash", () => {
  it("truncates to UTC day + hour", () => {
    const d = new Date("2026-03-04T17:45:12.000Z");
    const parts = utcDayParts(d);
    expect(parts.day).toBe("2026-03-04");
    expect(parts.hour).toBe(17);
    expect(parts.date.toISOString()).toBe("2026-03-04T00:00:00.000Z");
    expect(utcDateKey(d)).toBe("2026-03-04");
  });

  it("9. the session hash rotates daily (same IP, different day)", () => {
    const a = dailySessionHash("1.2.3.4", "2026-03-04", "salt");
    const b = dailySessionHash("1.2.3.4", "2026-03-05", "salt");
    const c = dailySessionHash("1.2.3.4", "2026-03-04", "salt");
    expect(a).not.toBe(b); // rotated
    expect(a).toBe(c); // deterministic within the day
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("I4 — clientIpFromHeaders", () => {
  const h = (map: Record<string, string>) => ({ get: (k: string) => map[k] ?? null });
  const previousHops = process.env.BYTE_TRUSTED_PROXY_HOPS;

  it("ignores forwarded headers until a proxy chain is explicitly trusted", () => {
    delete process.env.BYTE_TRUSTED_PROXY_HOPS;
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("unknown");
  });
  it("selects the rightmost client hop when the trusted proxy count is configured", () => {
    process.env.BYTE_TRUSTED_PROXY_HOPS = "2";
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "9.9.9.9, 8.8.8.8, 10.0.0.1" }))).toBe("8.8.8.8");
    process.env.BYTE_TRUSTED_PROXY_HOPS = previousHops;
  });
  it("does not accept x-real-ip without a trusted proxy declaration", () => {
    delete process.env.BYTE_TRUSTED_PROXY_HOPS;
    expect(clientIpFromHeaders(h({ "x-real-ip": "8.8.8.8" }))).toBe("unknown");
    expect(clientIpFromHeaders(h({}))).toBe("unknown");
    if (previousHops === undefined) delete process.env.BYTE_TRUSTED_PROXY_HOPS;
    else process.env.BYTE_TRUSTED_PROXY_HOPS = previousHops;
  });
});

describe("I4 — entity type guard", () => {
  it("accepts creator/recipe/article/product only", () => {
    expect(isAnalyticsEntityType("creator")).toBe(true);
    expect(isAnalyticsEntityType("recipe")).toBe(true);
    expect(isAnalyticsEntityType("article")).toBe(true);
    expect(isAnalyticsEntityType("product")).toBe(true);
    expect(isAnalyticsEntityType("comment")).toBe(false);
    expect(isAnalyticsEntityType("")).toBe(false);
  });
});
