import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { readJsonBodyBounded, trustedClientIp } from "@/lib/request-security";
import { recordAdImpression } from "@/lib/repositories/ads";
import { recordSponsorImpression } from "@/lib/repositories/sponsors";

const impressionSchema = z.object({
  kind: z.enum(["ad", "sponsor"]),
  id: z.string().trim().min(1).max(120),
});

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const ip = trustedClientIp(request.headers);
  const allowed = ip
    ? await rateLimitAsync(`ad-imp:ip:${ip}`, 120, 60_000)
    : await rateLimitAsync("ad-imp:unattributed", 240, 60_000);
  if (!allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }

  const bounded = await readJsonBodyBounded(request, 2048);
  if (!bounded.ok) {
    return NextResponse.json(
      { error: bounded.error },
      { status: bounded.status, headers: NO_STORE },
    );
  }

  const parsed = impressionSchema.safeParse(bounded.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  try {
    const recorded =
      parsed.data.kind === "ad"
        ? await recordAdImpression(parsed.data.id)
        : await recordSponsorImpression(parsed.data.id);
    return NextResponse.json({ ok: true, recorded }, { status: 200, headers: NO_STORE });
  } catch (error) {
    console.error("[api/ads/impression POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}
