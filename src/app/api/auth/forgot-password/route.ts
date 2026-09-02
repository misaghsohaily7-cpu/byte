import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/lib/repositories/users";

/**
 * POST /api/auth/forgot-password (R5a) — public.
 *
 * ALWAYS answers { ok: true } for well-formed requests (no account
 * enumeration). The reset LINK goes to the SERVER LOG (dev.log) — there is
 * NO email service yet, and the response/page never claim one was sent
 * (owner-ordered honesty). Rate limit: 3 requests / hour / email
 * (in-memory — Redis swap point documented in rate-limit.ts).
 */
const schema = z.object({ email: z.string().email() });

export async function POST(request: Request) {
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
  const email = parsed.data.email.trim().toLowerCase();

  if (!rateLimit(`forgot:${email}`, 3, 60 * 60_000)) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message_fa: "تعداد درخواست‌ها زیاد است — یک ساعت دیگر دوباره تلاش کنید.",
        message_en: "Too many requests — try again in an hour.",
      },
      { status: 429 },
    );
  }

  try {
    const result = await requestPasswordReset(email);
    if (result.ok && result.devLink) {
      // server log ONLY — never shown as "email sent" anywhere (honest UX)
      console.log(
        `[auth] password reset link (30min, single-use) for ${email}: ${result.devLink}`,
      );
    } else {
      console.log(
        `[auth] forgot-password for ${email}: no reset link issued (unknown email or passwordless account)`,
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/auth/forgot-password]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
