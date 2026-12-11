import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/lib/repositories/users";
import { readJsonBodyBounded, trustedClientIp } from "@/lib/request-security";

/**
 * POST /api/auth/forgot-password (R5a) — public.
 *
 * ALWAYS answers { ok: true } for well-formed requests (no account
 * enumeration). The reset link is never logged or returned from this endpoint.
 * Rate limit: 10 requests / 15 min / IP (or 20 unattributed) + 3 requests / hour / email.
 */
const schema = z.object({ email: z.string().trim().email().max(254) });
const MAX_AUTH_BODY = 2 * 1024;

function rateLimitedResponse() {
  return NextResponse.json(
    {
      error: "rate_limited",
      message_fa: "تعداد درخواست‌ها زیاد است — یک ساعت دیگر دوباره تلاش کنید.",
      message_en: "Too many requests — try again in an hour.",
    },
    { status: 429 },
  );
}

export async function POST(request: Request) {
  const ip = trustedClientIp(request.headers);
  if (ip) {
    if (!(await rateLimitAsync(`forgot:ip:${ip}`, 10, 15 * 60_000))) {
      return rateLimitedResponse();
    }
  } else if (!(await rateLimitAsync("forgot:unattributed", 20, 15 * 60_000))) {
    return rateLimitedResponse();
  }

  const bounded = await readJsonBodyBounded(request, MAX_AUTH_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error === "too_large" ? "too_large" : "invalid_input" }, { status: bounded.status });
  const body = bounded.value;
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const email = parsed.data.email.trim().toLowerCase();

  if (!(await rateLimitAsync(`forgot:${email}`, 3, 60 * 60_000))) {
    return rateLimitedResponse();
  }

  try {
    await requestPasswordReset(email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/auth/forgot-password]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
