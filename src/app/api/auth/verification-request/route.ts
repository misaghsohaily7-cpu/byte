import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { emailTransport } from "@/lib/email/provider";
import { requestEmailVerification } from "@/lib/repositories/email-verification";

const schema = z.object({ email: z.string().trim().email().max(254) });

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const email = parsed.data.email.toLowerCase();
  if (!rateLimit(`verify-request:${email}`, 3, 60 * 60_000)) {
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
