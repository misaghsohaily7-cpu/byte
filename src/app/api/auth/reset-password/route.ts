import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { resetPassword } from "@/lib/repositories/users";

/**
 * POST /api/auth/reset-password (R5a) — public, single-use.
 * Body: { token, password (8..72, trimmed server-side) }.
 * On success the reset jti is cleared (token dead) + sessionVersion bumps
 * (stale admin//me sessions bounce).
 * H2 — rate limit: 10 token attempts / 15 min / IP (token-probe hardening).
 */
const schema = z.object({
  token: z.string().min(20),
  password: z.string().min(8).max(72),
});

/** first forwarded hop → best-effort client IP (dev: "local") */
function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function POST(request: Request) {
  if (!rateLimit(`reset-pw:${clientKey(request)}`, 10, 15 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = await resetPassword(
      parsed.data.token.trim(),
      parsed.data.password.trim(),
    );
    if (result.ok) return NextResponse.json({ ok: true });
    return NextResponse.json(
      {
        error: "invalid_or_expired",
        message_fa: "لینک نامعتبر است یا منقضی شده — دوباره درخواست بدهید.",
        message_en: "Link invalid or expired — request a new one.",
      },
      { status: 400 },
    );
  } catch (error) {
    console.error("[api/auth/reset-password]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
