/**
 * Process-level L1 memory cache with epoch invalidation & in-flight coalescing.
 *
 * Complements Next.js `unstable_cache` (which is bypassed in some dev/serverless
 * cold paths) and Redis L2 (when configured) so repeated requests within the
 * same Node worker avoid multi-second round-trips to Neon PostgreSQL.
 *
 * Security & test guarantees:
 *  - Every caller includes explicit accessLevel / slug keys in `key`.
 *  - Stored on `globalThis` so dev HMR reloads keep warm state while
 *    `bumpMemoryCacheVersion()` invalidates everything instantaneously.
 *  - Bypassed automatically in Vitest unless `{ allowInTest: true }` is passed.
 */

type CacheEntry = {
  value: unknown;
  expiresAt: number;
};

type MemoryCacheStore = {
  epoch: number;
  entries: Map<string, CacheEntry>;
  inflight: Map<string, Promise<unknown>>;
  lastExternalVersion: string | null;
};

const MAX_ENTRIES = 250;
const GLOBAL_KEY = "__byteMemoryCache";

function getStore(): MemoryCacheStore {
  const g = globalThis as Record<string, unknown>;
  const existing = g[GLOBAL_KEY] as Partial<MemoryCacheStore> | undefined;
  if (
    existing
    && typeof existing.epoch === "number"
    && existing.entries instanceof Map
    && existing.inflight instanceof Map
  ) {
    if (typeof existing.lastExternalVersion !== "string") {
      existing.lastExternalVersion = null;
    }
    return existing as MemoryCacheStore;
  }
  const created: MemoryCacheStore = {
    epoch: 0,
    entries: new Map(),
    inflight: new Map(),
    lastExternalVersion: null,
  };
  g[GLOBAL_KEY] = created;
  return created;
}

/** Invalidate all cached L1 entries synchronously and prevent stale in-flight writes. */
export function bumpMemoryCacheVersion(): void {
  const store = getStore();
  store.epoch += 1;
  store.entries.clear();
}

/**
 * Sync local L1 epoch against an external distributed version (e.g. Redis catalog version).
 * First non-empty observation establishes the baseline without evicting; any subsequent
 * change evicts stale L1 entries automatically across instances.
 */
export function syncMemoryCacheExternalEpoch(externalVersion: string): void {
  const normalized = externalVersion.trim();
  if (!normalized) return;

  const store = getStore();
  if (store.lastExternalVersion === null) {
    store.lastExternalVersion = normalized;
    return;
  }

  if (store.lastExternalVersion !== normalized) {
    store.lastExternalVersion = normalized;
    bumpMemoryCacheVersion();
  }
}

/** Test-only helper to clear the observed external version baseline. */
export function resetMemoryCacheExternalEpochForTest(): void {
  getStore().lastExternalVersion = null;
}

export async function withMemoryCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  options?: { allowInTest?: boolean },
): Promise<T> {
  if (process.env.VITEST && !options?.allowInTest) {
    return loader();
  }

  const store = getStore();
  const epochAtStart = store.epoch;
  const scopedKey = `${epochAtStart}:${key}`;
  const now = Date.now();

  const hit = store.entries.get(scopedKey);
  if (hit && hit.expiresAt > now) {
    return hit.value as T;
  }
  if (hit) {
    store.entries.delete(scopedKey);
  }

  const existingInflight = store.inflight.get(scopedKey);
  if (existingInflight) {
    return existingInflight as Promise<T>;
  }

  const pending = loader()
    .then((value) => {
      if (store.epoch === epochAtStart && ttlMs > 0) {
        if (store.entries.size >= MAX_ENTRIES) {
          const oldestKey = store.entries.keys().next().value;
          if (oldestKey !== undefined) {
            store.entries.delete(oldestKey);
          }
        }
        store.entries.set(scopedKey, {
          value,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return value;
    })
    .finally(() => {
      store.inflight.delete(scopedKey);
    });

  store.inflight.set(scopedKey, pending);
  return pending;
}
