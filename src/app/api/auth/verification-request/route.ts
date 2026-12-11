import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { emailTransport } from "@/lib/email/provider";
import { requestEmailVerification } from "@/lib/repositories/email-verification";
import { readJsonBodyBounded, trustedClientIp } from "@/lib/request-security";

const schema = z.object({ email: z.string().trim().email().max(254) });
const MAX_AUTH_BODY = 2 * 1024;

export async function POST(request: Request) {
  const ip = trustedClientIp(request.headers);
  if (ip) {
    if (!(await rateLimitAsync(`verify-request:ip:${ip}`, 10, 15 * 60_000))) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
  } else if (!(await rateLimitAsync("verify-request:unattributed", 20, 15 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const bounded = await readJsonBodyBounded(request, MAX_AUTH_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error === "too_large" ? "too_large" : "invalid_input" }, { status: bounded.status });
  const body = bounded.value;
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const email = parsed.data.email.toLowerCase();
  if (!(await rateLimitAsync(`verify-request:${email}`, 3, 60 * 60_000))) {
    return NextResponse.json({ ok: true });
  }
  if (!emailTransport()) return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
  try {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, email: true, emailVerifiedAt: true, passwordHash: true } });
    let localLink: string | undefined;
    if (user && !user.emailVerifiedAt && user.passwordHash) {
      const result = await requestEmailVerification(user.id, user.email);
      localLink = result.ok ? result.localLink : undefined;
    }
    return NextResponse.json({ ok: true, ...(process.env.NODE_ENV !== "production" && localLink ? { verificationUrl: localLink } : {}) });
  } catch {
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
