/**
 * check-handle.test.ts (I6) — the best-effort Instagram check: status
 * classification, the four outcomes, and the 24h cache (which is also the
 * "1 check per handle per day" rate limit).
 */
import { describe, expect, it, vi } from "vitest";

import { classifyHandleStatus, createHandleChecker } from "./check-handle";

describe("I6 — classifyHandleStatus", () => {
  it("maps 200→found, 404→not_found, everything else→blocked", () => {
    expect(classifyHandleStatus(200)).toBe("found");
    expect(classifyHandleStatus(404)).toBe("not_found");
    expect(classifyHandleStatus(403)).toBe("blocked");
    expect(classifyHandleStatus(429)).toBe("blocked");
    expect(classifyHandleStatus(500)).toBe("blocked");
  });
});

describe("I6 — createHandleChecker", () => {
  const checker = (status: number | "throw", now: () => number) => {
    const fetcher = vi.fn(async () => {
      if (status === "throw") throw new Error("network");
      return { status };
    });
    return { fetcher, check: createHandleChecker({ fetcher, now }) };
  };

  it("1. returns 'found' for 200", async () => {
    const { check } = checker(200, () => 0);
    expect((await check("chef_test")).result).toBe("found");
  });

  it("2. returns 'not_found' for 404", async () => {
    const { check } = checker(404, () => 0);
    expect((await check("ghost")).result).toBe("not_found");
  });

  it("3. returns 'blocked' for 403/429", async () => {
    expect((await checker(403, () => 0).check("a")).result).toBe("blocked");
    expect((await checker(429, () => 0).check("b")).result).toBe("blocked");
  });

  it("4. returns 'error' on a network failure", async () => {
    const { check } = checker("throw", () => 0);
    expect((await check("x")).result).toBe("error");
  });

  it("5/6. caches within 24h (no re-check) and re-checks after the TTL", async () => {
    let t = 0;
    const { fetcher, check } = checker(200, () => t);
    const first = await check("chef_test");
    expect(first.cached).toBe(false);
    t = 1000;
    const second = await check("chef_test");
    expect(second.cached).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1); // rate-limited

    t = 25 * 60 * 60 * 1000;
    const third = await check("chef_test");
    expect(third.cached).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("lowercases/normalizes the handle as the cache key", async () => {
    const { fetcher, check } = checker(200, () => 0);
    await check("Chef_Test");
    await check("chef_test");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
