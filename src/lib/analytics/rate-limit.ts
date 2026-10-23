/**
 * rate-limit.ts (I4) — a tiny in-memory sliding-window limiter for the
 * fire-and-forget analytics beacon. Per server instance (no Redis): the goal
 * is abuse damping, not billing-grade accuracy. Factory + injected clock so
 * the windowing is unit-tested deterministically.
 */
export type RateLimiter = (key: string) => boolean; // true = allowed

export function createRateLimiter({
  limit,
  windowMs,
  now = () => Date.now(),
  maxKeys = 10_000,
}: {
  limit: number;
  windowMs: number;
  now?: () => number;
  /** cap the key map so a flood of IPs cannot grow memory unbounded */
  maxKeys?: number;
}): RateLimiter {
  const hits = new Map<string, number[]>();
  let lastSweepAt = Number.NEGATIVE_INFINITY;

  return function allow(key: string): boolean {
    const t = now();
    const cutoff = t - windowMs;

    // Under a high-cardinality flood, sweep at most once per window. If all
    // keys remain active, reject unseen keys instead of growing memory.
    if (!hits.has(key) && hits.size >= maxKeys) {
      if (t - lastSweepAt >= windowMs) {
        for (const [k, times] of hits) {
          const kept = times.filter((x) => x > cutoff);
          if (kept.length === 0) hits.delete(k);
          else hits.set(k, kept);
        }
        lastSweepAt = t;
      }
      if (hits.size >= maxKeys) return false;
    }

    const recent = (hits.get(key) ?? []).filter((x) => x > cutoff);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(t);
    hits.set(key, recent);
    return true;
  };
}

/** The shared limiter for the analytics endpoint: 100 requests / minute / IP. */
export const analyticsRateLimiter = createRateLimiter({ limit: 100, windowMs: 60_000 });
