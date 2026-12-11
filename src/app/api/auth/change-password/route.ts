import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { requireLiveMe } from "@/lib/me-guard";
import { changeUserPassword } from "@/lib/repositories/users";
import { isValidNewPassword } from "@/lib/password-policy";
import { readJsonBodyBounded } from "@/lib/request-security";

/**
 * POST /api/auth/change-password (R5a) — session required.
 * Body: { currentPassword, newPassword (8..72 UTF-8 bytes, kept exactly as entered) }.
 * On success: re-hashed + sessionVersion bumps — every existing session,
 * including the current one, must sign in again with the new password.
 * H2 — rate limit: 5 attempts / 15 min / user (current-password brute force).
 */
const schema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().refine(isValidNewPassword),
});
const MAX_AUTH_BODY = 2 * 1024;

export async function POST(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  const userId = gate.userId;

  if (!(await rateLimitAsync(`change-pw:${userId}`, 5, 15 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const bounded = await readJsonBodyBounded(request, MAX_AUTH_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error === "too_large" ? "too_large" : "invalid_input" }, { status: bounded.status });
  const body = bounded.value;
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = await changeUserPassword(
      userId,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
    if (result.ok) return NextResponse.json({ ok: true });
    if (result.reason === "wrong_current") {
      return NextResponse.json(
        {
          error: "wrong_current",
          message_fa: "رمز فعلی درست نیست.",
          message_en: "Current password is incorrect.",
        },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    console.error("[api/auth/change-password]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
