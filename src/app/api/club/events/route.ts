import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { recordClubEvent } from "@/lib/repositories/members";
import { trustedClientIp } from "@/lib/request-security";

const eventSchema = z.object({
  event: z.enum(["offer_view", "content_access"]),
  tier: z.enum(["club", "pro"]).optional(),
});

export async function POST(request: Request) {
  const me = await requireLiveMe();
  const userId = me.ok ? me.userId : null;
  const key = userId ?? trustedClientIp(request.headers) ?? "anonymous";
  if (!(await rateLimitAsync(`club-event:${key}`, 30, 60_000))) {
    return NextResponse.json({ ok: true }, { status: 202 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  await recordClubEvent({ userId, event: parsed.data.event, tier: parsed.data.tier });
  return NextResponse.json({ ok: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
}
