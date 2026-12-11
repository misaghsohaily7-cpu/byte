import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRateLimiter, rateLimit, rateLimitAsync } from "./rate-limit";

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

describe("rateLimitAsync", () => {
  const savedUrl = process.env.UPSTASH_REDIS_REST_URL;
  const savedToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const savedRestUrl = process.env.REDIS_REST_URL;
  const savedRestToken = process.env.REDIS_REST_TOKEN;

  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.REDIS_REST_URL;
    delete process.env.REDIS_REST_TOKEN;
  });

  afterEach(() => {
    if (savedUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = savedUrl;
    if (savedToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = savedToken;
    if (savedRestUrl === undefined) delete process.env.REDIS_REST_URL;
    else process.env.REDIS_REST_URL = savedRestUrl;
    if (savedRestToken === undefined) delete process.env.REDIS_REST_TOKEN;
    else process.env.REDIS_REST_TOKEN = savedRestToken;
    vi.unstubAllGlobals();
  });

  it("falls back to local rateLimit when Redis env vars are unset", async () => {
    expect(await rateLimitAsync("async:local", 2, 60_000)).toBe(true);
    expect(await rateLimitAsync("async:local", 2, 60_000)).toBe(true);
    expect(await rateLimitAsync("async:local", 2, 60_000)).toBe(false);
  });

  it("uses Redis distributed result when configured and falls back locally on HTTP error", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token-xyz";

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ result: 2 }, { result: 1 }]), { status: 200 }))
      .mockResolvedValueOnce(new Response("err", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await rateLimitAsync("async:redis", 1, 60_000)).toBe(true);
    expect(await rateLimitAsync("async:redis", 1, 60_000)).toBe(false);
    // HTTP 500 degrades cleanly to per-process fallback
    expect(await rateLimitAsync("async:redis-err", 1, 60_000)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
