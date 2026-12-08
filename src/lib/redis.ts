/**
 * Lightweight dependency-free Redis REST client (Upstash / HTTP REST compatible).
 *
 * Designed with automatic local fallback: when UPSTASH_REDIS_REST_URL /
 * REDIS_REST_URL and token are unset, or if Redis errors/times out, callers
 * cleanly degrade without throwing so dev/test and single-instance deployments
 * require zero configuration.
 */

type RedisConfig = {
  url: string;
  token: string;
  prefix: string;
  timeoutMs: number;
};

type RedisRestResponse<T = unknown> = {
  result?: T;
  error?: string;
};

const DEFAULT_TIMEOUT_MS = 1500;
const CATALOG_VERSION_KEY = "cache:catalog:v";
const DEFAULT_CATALOG_VERSION_TTL_MS = 5_000;

let warnedUnavailable = false;
let cachedCatalogVersion: string | null = null;
let cachedCatalogVersionExpiresAt = 0;

function warnOnce(message: string, detail?: unknown): void {
  if (warnedUnavailable) return;
  warnedUnavailable = true;
  console.warn(`[redis] ${message}`, detail ?? "");
}

function readRedisConfig(): RedisConfig {
  const rawUrl = (process.env.UPSTASH_REDIS_REST_URL ?? process.env.REDIS_REST_URL ?? "").trim();
  const url = rawUrl.replace(/\/+$/, "");
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.REDIS_REST_TOKEN ?? "").trim();
  const rawPrefix = (process.env.REDIS_KEY_PREFIX ?? "byte:").trim();
  const prefix = rawPrefix || "byte:";

  const parsedTimeout = Number(process.env.REDIS_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout)
    ? Math.min(10_000, Math.max(100, Math.floor(parsedTimeout)))
    : DEFAULT_TIMEOUT_MS;

  return { url, token, prefix, timeoutMs };
}

export function isRedisConfigured(): boolean {
  const cfg = readRedisConfig();
  return Boolean(cfg.url && cfg.token);
}

export async function redisCommand<T = unknown>(
  command: Array<string | number>,
): Promise<T | null> {
  const cfg = readRedisConfig();
  if (!cfg.url || !cfg.token) return null;

  try {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });

    if (!res.ok) {
      warnOnce(`HTTP ${res.status} on command ${String(command[0] ?? "")}`);
      return null;
    }

    const body = (await res.json()) as RedisRestResponse<T>;
    if (body?.error) {
      warnOnce(`Command error: ${body.error}`);
      return null;
    }

    return body?.result ?? null;
  } catch (error) {
    warnOnce("Command failed, falling back cleanly", error instanceof Error ? error.message : String(error));
    return null;
  }
}

export async function redisPipeline(
  commands: Array<Array<string | number>>,
): Promise<Array<{ result?: unknown; error?: string }> | null> {
  const cfg = readRedisConfig();
  if (!cfg.url || !cfg.token) return null;

  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });

    if (!res.ok) {
      warnOnce(`HTTP ${res.status} on pipeline`);
      return null;
    }

    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) {
      warnOnce("Unexpected pipeline response shape");
      return null;
    }

    return body as Array<{ result?: unknown; error?: string }>;
  } catch (error) {
    warnOnce("Pipeline failed, falling back cleanly", error instanceof Error ? error.message : String(error));
    return null;
  }
}

export async function redisGetJson<T>(key: string): Promise<T | null> {
  const cfg = readRedisConfig();
  if (!cfg.url || !cfg.token) return null;

  const raw = await redisCommand<string | null>(["GET", `${cfg.prefix}${key}`]);
  if (typeof raw !== "string" || !raw) return null;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function redisSetJson(
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<boolean> {
  const cfg = readRedisConfig();
  if (!cfg.url || !cfg.token) return false;

  const ttl = Math.max(1, Math.floor(ttlSeconds));
  const serialized = JSON.stringify(value);
  const result = await redisCommand<string>(["SET", `${cfg.prefix}${key}`, serialized, "EX", ttl]);
  return result === "OK";
}

export async function redisFixedWindowHit(
  key: string,
  max: number,
  windowMs: number,
  now = Date.now(),
): Promise<boolean | null> {
  const cfg = readRedisConfig();
  if (!cfg.url || !cfg.token) return null;
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(windowMs) || windowMs <= 0) {
    return null;
  }

  const bucket = Math.floor(now / windowMs);
  const fullKey = `${cfg.prefix}rl:${key}:${bucket}`;
  const expireMs = Math.max(1000, Math.floor(windowMs) + 1000);

  const pipelineRes = await redisPipeline([
    ["INCR", fullKey],
    ["PEXPIRE", fullKey, expireMs],
  ]);

  if (!pipelineRes || pipelineRes.length === 0 || pipelineRes[0]?.error) {
    return null;
  }

  const rawCount = pipelineRes[0]?.result;
  const count = typeof rawCount === "number"
    ? rawCount
    : typeof rawCount === "string"
      ? Number(rawCount)
      : Number.NaN;

  if (!Number.isFinite(count)) return null;
  return count <= max;
}

export async function redisPing(): Promise<"ok" | "degraded" | "unconfigured"> {
  if (!isRedisConfigured()) return "unconfigured";

  const result = await redisCommand<string>(["PING"]);
  return result === "PONG" ? "ok" : "degraded";
}

export async function getRedisCatalogVersion(): Promise<string> {
  const cfg = readRedisConfig();
  if (!cfg.url || !cfg.token) return "0";

  const raw = await redisCommand<string | number | null>(["GET", `${cfg.prefix}${CATALOG_VERSION_KEY}`]);
  if (raw === null || raw === undefined) return "0";
  return String(raw);
}

/** Test-only helper to clear the local cached catalog version. */
export function resetRedisCatalogVersionCacheForTest(): void {
  cachedCatalogVersion = null;
  cachedCatalogVersionExpiresAt = 0;
}

export async function getCachedRedisCatalogVersion(
  ttlMs = DEFAULT_CATALOG_VERSION_TTL_MS,
): Promise<string> {
  if (!isRedisConfigured()) return "0";

  const now = Date.now();
  if (cachedCatalogVersion !== null && now < cachedCatalogVersionExpiresAt) {
    return cachedCatalogVersion;
  }

  const version = await getRedisCatalogVersion();
  cachedCatalogVersion = version;
  cachedCatalogVersionExpiresAt = Date.now() + Math.max(0, ttlMs);
  return version;
}

export async function bumpRedisCatalogVersion(): Promise<void> {
  const cfg = readRedisConfig();
  cachedCatalogVersion = null;
  cachedCatalogVersionExpiresAt = 0;
  if (!cfg.url || !cfg.token) return;

  try {
    const next = await redisCommand<number | string>(["INCR", `${cfg.prefix}${CATALOG_VERSION_KEY}`]);
    if (next !== null && next !== undefined) {
      cachedCatalogVersion = String(next);
      cachedCatalogVersionExpiresAt = Date.now() + DEFAULT_CATALOG_VERSION_TTL_MS;
    }
  } catch {
    // Non-fatal invalidation
  }
}

export async function withCatalogRedisCache<T>(
  cacheKey: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  if (!isRedisConfigured()) {
    return loader();
  }

  const version = await getRedisCatalogVersion();
  const fullKey = `cache:v${version}:${cacheKey}`;

  const cached = await redisGetJson<{ v: T }>(fullKey);
  if (cached && typeof cached === "object" && "v" in cached) {
    return cached.v;
  }

  const fresh = await loader();
  void redisSetJson(fullKey, { v: fresh }, ttlSeconds);
  return fresh;
}
