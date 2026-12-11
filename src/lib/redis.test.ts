import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bumpRedisCatalogVersion,
  getCachedRedisCatalogVersion,
  isRedisConfigured,
  redisFixedWindowHit,
  redisPing,
  resetRedisCatalogVersionCacheForTest,
  withCatalogRedisCache,
} from "./redis";

const ENV_KEYS = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "REDIS_REST_URL",
  "REDIS_REST_TOKEN",
  "REDIS_KEY_PREFIX",
  "REDIS_TIMEOUT_MS",
] as const;

describe("redis REST client", () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      savedEnv[k] = process.env[k];
      delete process.env[k];
    }
    resetRedisCatalogVersionCacheForTest();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    resetRedisCatalogVersionCacheForTest();
    vi.unstubAllGlobals();
  });

  it("reports unconfigured and invokes loader directly without fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(isRedisConfigured()).toBe(false);
    const loader = vi.fn().mockResolvedValue({ ok: true });
    const value = await withCatalogRedisCache("catalog:public", 60, loader);

    expect(value).toEqual({ ok: true });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("redisFixedWindowHit sends single /pipeline INCR+PEXPIRE, enforces max, and returns null on failure", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test/";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok-123";
    process.env.REDIS_KEY_PREFIX = "byte:";

    let counter = 0;
    const fetchMock = vi.fn().mockImplementation(async (input: string, init?: RequestInit) => {
      if (input.endsWith("/pipeline")) {
        counter += 1;
        expect(init?.headers).toMatchObject({
          Authorization: "Bearer tok-123",
          "Content-Type": "application/json",
        });
        const commands = JSON.parse(String(init?.body)) as Array<Array<string | number>>;
        expect(commands[0]?.[0]).toBe("INCR");
        expect(String(commands[0]?.[1])).toMatch(/^byte:rl:login:ip:1\.2\.3\.4:\d+$/);
        expect(commands[1]?.[0]).toBe("PEXPIRE");
        expect(commands[1]?.[2]).toBe(61_000);
        return new Response(JSON.stringify([{ result: counter }, { result: 1 }]), { status: 200 });
      }
      return new Response("unexpected", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const now = 1_700_000_000_000;
    expect(await redisFixedWindowHit("login:ip:1.2.3.4", 2, 60_000, now)).toBe(true);
    expect(await redisFixedWindowHit("login:ip:1.2.3.4", 2, 60_000, now)).toBe(true);
    expect(await redisFixedWindowHit("login:ip:1.2.3.4", 2, 60_000, now)).toBe(false);

    // Network/HTTP error returns null cleanly
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 500 }));
    expect(await redisFixedWindowHit("login:ip:1.2.3.4", 2, 60_000, now)).toBeNull();
  });

  it("withCatalogRedisCache caches values including null, invalidates on version bump, and falls back on error", async () => {
    process.env.REDIS_REST_URL = "https://redis.example.test";
    process.env.REDIS_REST_TOKEN = "tok-abc";

    const store = new Map<string, string>();
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const cmd = JSON.parse(String(init?.body)) as Array<string | number>;
      const op = String(cmd[0]);
      const key = String(cmd[1]);
      if (op === "GET") {
        return new Response(JSON.stringify({ result: store.get(key) ?? null }), { status: 200 });
      }
      if (op === "SET") {
        store.set(key, String(cmd[2]));
        return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
      }
      if (op === "INCR") {
        const next = Number(store.get(key) ?? "0") + 1;
        store.set(key, String(next));
        return new Response(JSON.stringify({ result: next }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "unsupported" }), { status: 400 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const loader = vi
      .fn()
      .mockResolvedValueOnce({ versioned: "v0" })
      .mockResolvedValueOnce({ versioned: "v1" });

    const first = await withCatalogRedisCache("recipe:public:bread", 60, loader);
    await new Promise((r) => setTimeout(r, 0));
    const second = await withCatalogRedisCache("recipe:public:bread", 60, loader);

    expect(first).toEqual({ versioned: "v0" });
    expect(second).toEqual({ versioned: "v0" });
    expect(loader).toHaveBeenCalledTimes(1);

    await bumpRedisCatalogVersion();
    const afterBump = await withCatalogRedisCache("recipe:public:bread", 60, loader);
    expect(afterBump).toEqual({ versioned: "v1" });
    expect(loader).toHaveBeenCalledTimes(2);

    // Null results are safely cached via { v: null } wrapper
    const nullLoader = vi.fn().mockResolvedValue(null);
    expect(await withCatalogRedisCache("article:public:missing", 60, nullLoader)).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(await withCatalogRedisCache("article:public:missing", 60, nullLoader)).toBeNull();
    expect(nullLoader).toHaveBeenCalledTimes(1);

    // Redis error degrades gracefully to loader
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"));
    const fallbackLoader = vi.fn().mockResolvedValue({ fallback: true });
    expect(await withCatalogRedisCache("catalog:public", 60, fallbackLoader)).toEqual({ fallback: true });
    expect(fallbackLoader).toHaveBeenCalledTimes(1);
  });

  it("redisPing reports unconfigured, ok, and degraded cleanly", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await redisPing()).toBe("unconfigured");
    expect(fetchMock).not.toHaveBeenCalled();

    process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok-ping";

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ result: "PONG" }), { status: 200 }));
    expect(await redisPing()).toBe("ok");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual(["PING"]);

    fetchMock.mockResolvedValueOnce(new Response("down", { status: 503 }));
    expect(await redisPing()).toBe("degraded");

    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await redisPing()).toBe("degraded");
  });

  it("getCachedRedisCatalogVersion caches within TTL, returns 0 unconfigured, and updates on bump", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // Unconfigured: returns "0" with zero fetch calls
    expect(await getCachedRedisCatalogVersion()).toBe("0");
    expect(fetchMock).not.toHaveBeenCalled();

    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
    process.env.REDIS_REST_URL = "https://redis.example.test";
    process.env.REDIS_REST_TOKEN = "tok-ver";

    let remoteVersion = 4;
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      const cmd = JSON.parse(String(init?.body)) as Array<string | number>;
      if (cmd[0] === "GET") {
        return new Response(JSON.stringify({ result: String(remoteVersion) }), { status: 200 });
      }
      if (cmd[0] === "INCR") {
        remoteVersion += 1;
        return new Response(JSON.stringify({ result: remoteVersion }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "unexpected" }), { status: 400 });
    });

    expect(await getCachedRedisCatalogVersion(5_000)).toBe("4");
    expect(await getCachedRedisCatalogVersion(5_000)).toBe("4");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Remote change becomes visible after TTL expiry
    remoteVersion = 7;
    vi.setSystemTime(1_700_000_005_001);
    expect(await getCachedRedisCatalogVersion(5_000)).toBe("7");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Local bump advances cached version immediately without needing another GET
    await bumpRedisCatalogVersion();
    expect(await getCachedRedisCatalogVersion(5_000)).toBe("8");
    expect(fetchMock).toHaveBeenCalledTimes(3); // 2 GET + 1 INCR
  });
});
