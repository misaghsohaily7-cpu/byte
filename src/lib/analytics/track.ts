import { createHash } from "node:crypto";

/**
 * track.ts (I4) — PURE analytics primitives. No DB, no request context: the
 * route handler, the aggregation job and vitest share these rules.
 *
 * PRIVACY: the visitor's IP is NEVER stored. It is combined with the UTC day
 * and a server salt, hashed (sha256), and only that hash is persisted — so a
 * visitor cannot be followed across days and the stored value is not
 * reversible to an address.
 */

export const ANALYTICS_ENTITY_TYPES = ["creator", "recipe"] as const;
export type AnalyticsEntityType = (typeof ANALYTICS_ENTITY_TYPES)[number];

export function isAnalyticsEntityType(value: string): value is AnalyticsEntityType {
  return (ANALYTICS_ENTITY_TYPES as readonly string[]).includes(value);
}

/**
 * Top-level domain from a referrer URL, or "direct". www. is stripped; a
 * referrer from the site's own host is "direct" (internal navigation is not
 * acquisition). Unknown/invalid → "direct".
 */
export function parseReferrerDomain(
  referrer: string | null | undefined,
  selfHost?: string,
): string {
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "direct";
  }
  if (!host) return "direct";
  const self = selfHost?.toLowerCase().replace(/^www\./, "");
  if (self && (host === self || host.endsWith(`.${self}`))) return "direct";
  const parts = host.split(".");
  return parts.length <= 2 ? host : parts.slice(-2).join(".");
}

/** UTC day key ("YYYY-MM-DD") for a Date. */
export function utcDateKey(d: Date): string {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

/** UTC midnight Date for a Date's day (what @db.Date stores). */
export function utcDayDate(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** { date (UTC midnight), hour (0-23), day ("YYYY-MM-DD") } for a timestamp. */
export function utcDayParts(d: Date): { date: Date; hour: number; day: string } {
  return { date: utcDayDate(d), hour: d.getUTCHours(), day: utcDateKey(d) };
}

/** sha256(ip + day + salt) — rotates daily, never reversible to the IP. */
export function dailySessionHash(ip: string, day: string, salt: string): string {
  return createHash("sha256").update(`${ip}|${day}|${salt}`).digest("hex");
}

/** Client IP from proxy headers. Prefers the first x-forwarded-for hop. */
export function clientIpFromHeaders(headers: {
  get(name: string): string | null;
}): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
