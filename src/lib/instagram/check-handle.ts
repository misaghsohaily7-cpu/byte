/**
 * check-handle.ts (I6) — BEST-EFFORT Instagram handle existence check.
 *
 * Instagram aggressively blocks automated requests, so this is deliberately
 * weak signal: a HEAD request classified into found / not_found / blocked /
 * error. It NEVER gates anything on its own — the admin is the authority.
 *
 * A 24h in-memory cache doubles as the "1 check per handle per day" rate
 * limit. Injectable fetcher/clock keep it unit-testable.
 */

export type HandleCheckResult = "found" | "not_found" | "blocked" | "error";

export const HANDLE_CHECK_TTL_MS = 24 * 60 * 60 * 1000;

/** Pure status classification (the whole signal lives here). */
export function classifyHandleStatus(status: number): HandleCheckResult {
  if (status === 200) return "found";
  if (status === 404) return "not_found";
  return "blocked"; // 403 / 429 / CAPTCHA walls / anything else unexpected
}

export type HandleCheckOutcome = {
  result: HandleCheckResult;
  cached: boolean;
  checkedAt: number;
};

type Fetcher = (url: string, init: RequestInit) => Promise<{ status: number }>;

function defaultFetcher(url: string, init: RequestInit): Promise<{ status: number }> {
  return fetch(url, init);
}

export function createHandleChecker(opts: {
  fetcher?: Fetcher;
  now?: () => number;
  ttlMs?: number;
} = {}): (handle: string, force?: boolean) => Promise<HandleCheckOutcome> {
  const fetcher = opts.fetcher ?? defaultFetcher;
  const now = opts.now ?? (() => Date.now());
  const ttlMs = opts.ttlMs ?? HANDLE_CHECK_TTL_MS;
  const cache = new Map<string, { result: HandleCheckResult; checkedAt: number }>();

  return async function check(handle: string, force = false): Promise<HandleCheckOutcome> {
    const key = handle.trim().toLowerCase();
    const t = now();
    const hit = cache.get(key);
    if (!force && hit && t - hit.checkedAt < ttlMs) {
      return { result: hit.result, cached: true, checkedAt: hit.checkedAt };
    }

    let result: HandleCheckResult;
    try {
      const res = await fetcher(`https://www.instagram.com/${encodeURIComponent(key)}/`, {
        method: "HEAD",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; BYTE-Verification/1.0)" },
        signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined,
      });
      result = classifyHandleStatus(res.status);
    } catch {
      result = "error";
    }

    cache.set(key, { result, checkedAt: t });
    return { result, cached: false, checkedAt: t };
  };
}

/** Process-wide checker (the 24h cache lives for the instance's lifetime). */
export const checkInstagramHandle = createHandleChecker();
