import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRateLimiter, rateLimit } from "./rate-limit";

/* Pure in-memory limiter over Date.now() — fake timers make the window
   deterministic. Unique keys per test keep the module-level buckets isolated. */
const T0 = 1_700_000_000_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("rateLimit", () => {
  it("passes N calls then blocks N+1 inside the window", () => {
    for (let i = 0; i < 3; i++) {
      expect(rateLimit("win:a", 3, 60_000), `call ${i + 1} should pass`).toBe(true);
    }
    expect(rateLimit("win:a", 3, 60_000)).toBe(false);
    expect(rateLimit("win:a", 3, 60_000)).toBe(false);
  });

  it("re-opens after the window slides past", () => {
    expect(rateLimit("win:b", 2, 60_000)).toBe(true);
    expect(rateLimit("win:b", 2, 60_000)).toBe(true);
    expect(rateLimit("win:b", 2, 60_000)).toBe(false);

    vi.setSystemTime(T0 + 60_001); // every hit is now outside the window
    expect(rateLimit("win:b", 2, 60_000)).toBe(true);
  });

  it("slides, not resets as a block: old hits expire one by one", () => {
    expect(rateLimit("win:c", 3, 60_000)).toBe(true); // t0
    expect(rateLimit("win:c", 3, 60_000)).toBe(true); // t0
    vi.setSystemTime(T0 + 59_000);
    expect(rateLimit("win:c", 3, 60_000)).toBe(true); // t0+59s → bucket full
    expect(rateLimit("win:c", 3, 60_000)).toBe(false);
    vi.setSystemTime(T0 + 61_000); // the two t0 hits expired
    expect(rateLimit("win:c", 3, 60_000)).toBe(true); // only the 59s hit remains
  });

  it("keys are isolated", () => {
    expect(rateLimit("iso:a", 1, 60_000)).toBe(true);
    expect(rateLimit("iso:a", 1, 60_000)).toBe(false);
    expect(rateLimit("iso:b", 1, 60_000)).toBe(true);
  });

  it("caps distinct keys and recovers when their windows expire", () => {
    let now = T0;
    const limited = createRateLimiter({ maxKeys: 2, now: () => now });
    expect(limited("a", 2, 1000)).toBe(true);
    expect(limited("b", 2, 1000)).toBe(true);
    expect(limited("c", 2, 1000)).toBe(false);
    expect(limited("a", 2, 1000)).toBe(true);
    now += 1001;
    expect(limited("c", 2, 1000)).toBe(true);
  });
});
