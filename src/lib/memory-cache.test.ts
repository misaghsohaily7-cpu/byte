import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bumpMemoryCacheVersion,
  resetMemoryCacheExternalEpochForTest,
  syncMemoryCacheExternalEpoch,
  withMemoryCache,
} from "./memory-cache";

describe("withMemoryCache (L1 cache)", () => {
  afterEach(() => {
    vi.useRealTimers();
    bumpMemoryCacheVersion();
    resetMemoryCacheExternalEpochForTest();
  });

  it("bypasses caching by default under Vitest", async () => {
    const loader = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("b");
    expect(await withMemoryCache("vitest:bypass", 60_000, loader)).toBe("a");
    expect(await withMemoryCache("vitest:bypass", 60_000, loader)).toBe("b");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("caches warm reads within TTL and expires cleanly", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);

    const loader = vi.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 2 });
    const first = await withMemoryCache("warm:ttl", 10_000, loader, { allowInTest: true });
    const second = await withMemoryCache("warm:ttl", 10_000, loader, { allowInTest: true });
    expect(first).toEqual({ count: 1 });
    expect(second).toEqual({ count: 1 });
    expect(loader).toHaveBeenCalledTimes(1);

    vi.setSystemTime(1_700_000_010_001);
    const third = await withMemoryCache("warm:ttl", 10_000, loader, { allowInTest: true });
    expect(third).toEqual({ count: 2 });
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("coalesces concurrent in-flight requests into one loader invocation", async () => {
    let resolveLoad!: (value: string) => void;
    const loader = vi.fn(
      () => new Promise<string>((resolve) => {
        resolveLoad = resolve;
      }),
    );

    const p1 = withMemoryCache("coalesce:k", 60_000, loader, { allowInTest: true });
    const p2 = withMemoryCache("coalesce:k", 60_000, loader, { allowInTest: true });
    expect(loader).toHaveBeenCalledTimes(1);

    resolveLoad("shared");
    await expect(Promise.all([p1, p2])).resolves.toEqual(["shared", "shared"]);
  });

  it("bumpMemoryCacheVersion invalidates cached keys and prevents stale in-flight writes", async () => {
    let resolveStale!: (value: string) => void;
    const loader = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise<string>((resolve) => {
          resolveStale = resolve;
        }),
      )
      .mockResolvedValueOnce("fresh");

    const stalePromise = withMemoryCache("epoch:k", 60_000, loader, { allowInTest: true });
    bumpMemoryCacheVersion();

    const freshResult = await withMemoryCache("epoch:k", 60_000, loader, { allowInTest: true });
    expect(freshResult).toBe("fresh");

    resolveStale("stale");
    await expect(stalePromise).resolves.toBe("stale");

    // Epoch cache still holds "fresh", not poisoned by resolved stale load
    const nextRead = await withMemoryCache("epoch:k", 60_000, loader, { allowInTest: true });
    expect(nextRead).toBe("fresh");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("syncMemoryCacheExternalEpoch establishes baseline without evicting and evicts when external version changes", async () => {
    const loader = vi
      .fn()
      .mockResolvedValueOnce("v1-data")
      .mockResolvedValueOnce("v2-data");

    // Warm L1 cache before first external version observation
    expect(await withMemoryCache("sync:k", 60_000, loader, { allowInTest: true })).toBe("v1-data");

    // Empty / whitespace versions are ignored
    syncMemoryCacheExternalEpoch("");
    syncMemoryCacheExternalEpoch("   ");
    expect(await withMemoryCache("sync:k", 60_000, loader, { allowInTest: true })).toBe("v1-data");
    expect(loader).toHaveBeenCalledTimes(1);

    // First non-empty observation sets baseline without evicting
    syncMemoryCacheExternalEpoch("1");
    expect(await withMemoryCache("sync:k", 60_000, loader, { allowInTest: true })).toBe("v1-data");
    expect(loader).toHaveBeenCalledTimes(1);

    // Same version stays warm
    syncMemoryCacheExternalEpoch("1");
    expect(await withMemoryCache("sync:k", 60_000, loader, { allowInTest: true })).toBe("v1-data");
    expect(loader).toHaveBeenCalledTimes(1);

    // Changed external version evicts L1 automatically
    syncMemoryCacheExternalEpoch("2");
    expect(await withMemoryCache("sync:k", 60_000, loader, { allowInTest: true })).toBe("v2-data");
    expect(loader).toHaveBeenCalledTimes(2);

    // Repeated read on same version hits L1 again
    syncMemoryCacheExternalEpoch("2");
    expect(await withMemoryCache("sync:k", 60_000, loader, { allowInTest: true })).toBe("v2-data");
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
