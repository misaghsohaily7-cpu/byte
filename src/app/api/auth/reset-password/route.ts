import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { resetPassword } from "@/lib/repositories/users";
import { isValidNewPassword } from "@/lib/password-policy";
import { createHash } from "node:crypto";
import { trustedClientIp } from "@/lib/request-security";
import { readJsonBodyBounded } from "@/lib/request-security";

/**
 * POST /api/auth/reset-password (R5a) — public, single-use.
 * Body: { token, password (8..72 UTF-8 bytes, kept exactly as entered) }.
 * On success the reset jti is cleared (token dead) + sessionVersion bumps
 * (stale admin//me sessions bounce).
 * H2 — rate limit: 10 token attempts / 15 min / IP (token-probe hardening).
 */
const schema = z.object({
  token: z.string().min(20),
  password: z.string().refine(isValidNewPassword),
});
const MAX_RESET_BODY = 8 * 1024;

export async function POST(request: Request) {
  const bounded = await readJsonBodyBounded(request, MAX_RESET_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error === "too_large" ? "too_large" : "invalid_input" }, { status: bounded.status });
  const body = bounded.value;
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const ip = trustedClientIp(request.headers);
  const tokenKey = createHash("sha256").update(parsed.data.token).digest("hex");
  if (
    (ip !== null && !(await rateLimitAsync(`reset-pw:ip:${ip}`, 10, 15 * 60_000))) ||
    !(await rateLimitAsync(`reset-pw:token:${tokenKey}`, 10, 15 * 60_000))
  ) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const result = await resetPassword(
      parsed.data.token.trim(),
      parsed.data.password,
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
