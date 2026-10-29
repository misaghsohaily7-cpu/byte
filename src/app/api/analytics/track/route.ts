import { NextResponse } from "next/server";
import { z } from "zod";

import { analyticsEntityExists, recordPageView } from "@/lib/repositories/analytics";
import { analyticsRateLimiter } from "@/lib/analytics/rate-limit";
import {
  ANALYTICS_ENTITY_TYPES,
  clientIpFromHeaders,
  dailySessionHash,
  parseReferrerDomain,
  utcDayParts,
} from "@/lib/analytics/track";

/**
 * POST /api/analytics/track (I4) — the public fire-and-forget view beacon.
 *
 * NO AUTH (public pages call it). NO PII: the client IP is hashed with the
 * UTC day + a server salt and only the hash is stored. Rate-limited 100/min
 * per IP. Returns 204 always when accepted; the client never awaits it.
 *
 * Fast path: one rate-limit check (in-memory) + one existence query + one
 * indexed insert.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  entityType: z.enum(ANALYTICS_ENTITY_TYPES),
  entityId: z.string().trim().min(1).max(64),
  referrer: z.string().max(500).nullable().optional(),
});

const noContent = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  // Without a declared trusted proxy chain there is no defensible per-client
  // identity. Do not merge every visitor into one fake "unknown" session.
  if (ip === "unknown") return noContent();
  if (!analyticsRateLimiter(ip)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { entityType, entityId } = parsed.data;

  if (!(await analyticsEntityExists(entityType, entityId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const now = new Date();
  const { date, hour, day } = utcDayParts(now);
  const salt = process.env.ANALYTICS_SALT;
  if (!salt && process.env.NODE_ENV === "production") {
    // Never persist low-entropy IP hashes with a public fallback salt.
    console.error("[analytics] tracking skipped: ANALYTICS_SALT is missing");
    return noContent();
  }
  const sessionHash = dailySessionHash(ip, day, salt ?? "development-only-no-production-tracking");
  const selfHost = request.headers.get("host")?.split(":")[0];
  const referrer = parseReferrerDomain(parsed.data.referrer ?? null, selfHost);

  try {
    await recordPageView({ entityType, entityId, date, hour, referrer, sessionHash });
  } catch {
    /* the beacon must never 500 the client — swallow write failures */
  }
  return noContent();
}
