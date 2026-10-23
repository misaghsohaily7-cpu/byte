/**
 * rate-limit.test.ts (I4) — deterministic sliding-window limiter.
 */
import { describe, expect, it } from "vitest";

import { createRateLimiter } from "./rate-limit";

describe("I4 — createRateLimiter", () => {
  it("5. allows up to the limit then blocks within the window", () => {
    let t = 0;
    const allow = createRateLimiter({ limit: 3, windowMs: 1000, now: () => t });
    expect(allow("ip")).toBe(true);
    expect(allow("ip")).toBe(true);
    expect(allow("ip")).toBe(true);
    expect(allow("ip")).toBe(false); // 4th blocked
  });

  it("recovers once the window slides", () => {
    let t = 0;
    const allow = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    allow("ip");
    allow("ip");
    expect(allow("ip")).toBe(false);
    t = 1001;
    expect(allow("ip")).toBe(true);
  });

  it("keys are independent", () => {
    const allow = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
    expect(allow("a")).toBe(true);
    expect(allow("b")).toBe(true);
    expect(allow("a")).toBe(false);
  });

  it("bounds memory and rejects unseen keys while all slots are active", () => {
    let t = 0;
    const allow = createRateLimiter({ limit: 2, windowMs: 1000, maxKeys: 2, now: () => t });
    expect(allow("a")).toBe(true);
    expect(allow("b")).toBe(true);
    expect(allow("new")).toBe(false);
    expect(allow("a")).toBe(true);
    t = 1001;
    expect(allow("new")).toBe(true);
  });
});
