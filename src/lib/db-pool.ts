export const DEFAULT_DB_CONNECTION_LIMIT = "12";
export const DEFAULT_DB_CONNECT_TIMEOUT = "15";
export const DEFAULT_DB_POOL_TIMEOUT = "20";

export interface PooledDatabaseUrlOptions {
  connectTimeout?: string;
  poolTimeout?: string;
}

function assertPositiveIntInRange(value: string, min: number, max: number, label: string): void {
  if (!/^[1-9]\d*$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`${label} must be an integer between ${min} and ${max}`);
  }
}

/** Bound each Prisma process and add resilient Postgres/Neon timeouts; explicit URL settings always take precedence. */
export function pooledDatabaseUrl(
  raw: string | undefined,
  limit = DEFAULT_DB_CONNECTION_LIMIT,
  options?: PooledDatabaseUrlOptions,
): string | undefined {
  if (!raw) return raw;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) return raw;

  if (!url.searchParams.has("connection_limit")) {
    assertPositiveIntInRange(limit, 1, 100, "BYTE_DB_CONNECTION_LIMIT");
    url.searchParams.set("connection_limit", limit);
  }

  if (!url.searchParams.has("connect_timeout")) {
    const connectTimeout = options?.connectTimeout ?? DEFAULT_DB_CONNECT_TIMEOUT;
    assertPositiveIntInRange(connectTimeout, 1, 300, "connect_timeout");
    url.searchParams.set("connect_timeout", connectTimeout);
  }

  if (!url.searchParams.has("pool_timeout")) {
    const poolTimeout = options?.poolTimeout ?? DEFAULT_DB_POOL_TIMEOUT;
    assertPositiveIntInRange(poolTimeout, 1, 300, "pool_timeout");
    url.searchParams.set("pool_timeout", poolTimeout);
  }

  return url.toString();
}
