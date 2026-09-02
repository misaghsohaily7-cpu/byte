/**
 * In-memory sliding-window rate limiter (R5a).
 *
 * SWAP POINT (documented per owner instruction): replace this module with
 * a Redis-backed implementation (same `allow()` signature) when the app
 * outgrows a single process. Keys survive per-process only.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);

  // lazy sweep so abandoned keys don't accumulate forever
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
  return true;
}
