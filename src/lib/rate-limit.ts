import { isRedisConfigured, redisFixedWindowHit } from "@/lib/redis";

/**
 * Per-process sliding-window limiter. Replace with a shared Redis/provider
 * implementation for multi-instance enforcement; this adapter is deliberately
 * bounded so high-cardinality traffic cannot grow process memory forever.
 */
type Bucket = { hits: number[]; windowMs: number };

export function createRateLimiter({
  maxKeys = 10_000,
  now = () => Date.now(),
}: {
  maxKeys?: number;
  now?: () => number;
} = {}) {
  const buckets = new Map<string, Bucket>();
  let lastSweepAt = Number.NEGATIVE_INFINITY;

  function sweepExpired(at: number) {
    for (const [key, bucket] of buckets) {
      const hits = bucket.hits.filter((hit) => at - hit < bucket.windowMs);
      if (hits.length === 0) buckets.delete(key);
      else buckets.set(key, { ...bucket, hits });
    }
    lastSweepAt = at;
  }

  return function rateLimit(key: string, max: number, windowMs: number): boolean {
    const at = now();
    let bucket = buckets.get(key);

    if (!bucket && buckets.size >= maxKeys) {
      // Sweep at most once per short window during key floods. If all buckets
      // are still active, fail closed for new keys until capacity is available.
      if (at - lastSweepAt >= Math.min(windowMs, 30_000)) sweepExpired(at);
      if (buckets.size >= maxKeys) return false;
    }

    const hits = (bucket?.hits ?? []).filter((hit) => at - hit < windowMs);
    if (hits.length >= max) {
      buckets.set(key, { hits, windowMs });
      return false;
    }
    hits.push(at);
    buckets.set(key, { hits, windowMs });
    return true;
  };
}

/** Default per-process limiter used by auth and write APIs. */
export const rateLimit = createRateLimiter();

/**
 * Distributed rate limiter for multi-instance production enforcement.
 * Uses Redis REST when configured (`UPSTASH_REDIS_REST_URL` / `REDIS_REST_URL`)
 * and falls back transparently to the bounded per-process `rateLimit` in dev/test
 * or if Redis is unreachable.
 */
export async function rateLimitAsync(
  key: string,
  max: number,
  windowMs: number,
): Promise<boolean> {
  if (isRedisConfigured()) {
    const distributed = await redisFixedWindowHit(key, max, windowMs);
    if (distributed !== null) return distributed;
  }
  return rateLimit(key, max, windowMs);
}
