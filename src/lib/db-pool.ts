/** Bound each Prisma process; explicit URL settings always take precedence. */
export function pooledDatabaseUrl(raw: string | undefined, limit = "5"): string | undefined {
  if (!raw) return raw;
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) return raw;
  if (!url.searchParams.has("connection_limit")) {
    if (!/^[1-9]\d*$/.test(limit) || Number(limit) > 100) {
      throw new Error("BYTE_DB_CONNECTION_LIMIT must be an integer between 1 and 100");
    }
    url.searchParams.set("connection_limit", limit);
  }
  return url.toString();
}
