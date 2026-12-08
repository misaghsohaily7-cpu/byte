import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { accountCodeFor } from "@/lib/account-identity";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { rateLimitAsync } from "@/lib/rate-limit";
import { canReferToday, findReferrerByCode } from "@/lib/repositories/referrals";
import { usernameSchema } from "@/lib/username";
import { isValidNewPassword } from "@/lib/password-policy";
import { trustedClientIp } from "@/lib/request-security";
import { readJsonBodyBounded } from "@/lib/request-security";
import { emailTransport } from "@/lib/email/provider";
import { requestEmailVerification } from "@/lib/repositories/email-verification";

/**
 * POST /api/auth/register — BYTE.ID account creation (C5-1).
 *
 * Public registration always creates a regular user. Privileged roles are
 * assigned through authenticated administration after identity verification.
 * Everything else is a plain "user".
 *
 * H2 — rate limit: 5 registrations / 10 min / IP (signup-spam hardening).
 *
 * Error contract (JSON): { error: "code" }
 *   invalid_input | email_taken | rate_limited | server_error
 */

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  username: usernameSchema,
  name: z.string().trim().min(2).max(40),
  password: z.string().refine(isValidNewPassword),
  /* I7 — optional referral code (attaches the first verified referrer only) */
  ref: z.string().trim().max(32).optional(),
});

const MAX_REGISTRATION_BODY = 16 * 1024;

export async function POST(request: Request) {
  if (!emailTransport()) return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
  const ip = trustedClientIp(request.headers);
  if (ip && !(await rateLimitAsync(`register:ip:${ip}`, 5, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  // This fallback slows automated floods when the host has no declared
  // trusted proxy chain; it intentionally does not derive identity from XFF.
  if (!(await rateLimitAsync("register:unattributed", 100, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const bounded = await readJsonBodyBounded(request, MAX_REGISTRATION_BODY);
  if (!bounded.ok) {
    return NextResponse.json({ error: bounded.error === "too_large" ? "too_large" : "invalid_input" }, { status: bounded.status });
  }
  const body = bounded.value;
  let createdUserId: string | null = null;

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const username = parsed.data.username;
  const name = parsed.data.name.trim();
  const password = parsed.data.password;

  try {
    const [existingEmail, existingUsername] = await Promise.all([
      db.user.findUnique({ where: { email }, select: { id: true } }),
      db.user.findUnique({ where: { username }, select: { id: true } }),
    ]);
    if (existingEmail) {
      return NextResponse.json({ error: "email_taken" }, { status: 409 });
    }
    if (existingUsername) {
      return NextResponse.json({ error: "username_taken" }, { status: 409 });
    }

    const role = "user";

    /* I7 — attach a referrer ONLY when the code resolves to a VERIFIED
       influencer who is under today's referral cap. Invalid/unverified codes
       (and emails that already exist, handled above) are silently ignored —
       the signup still succeeds. */
    let referredBy: string | null = null;
    let referredAt: Date | null = null;
    if (parsed.data.ref) {
      const referrer = await findReferrerByCode(parsed.data.ref);
      if (referrer && (await canReferToday(referrer.id))) {
        referredBy = referrer.id;
        referredAt = new Date();
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const id = randomUUID();
    const user = await db.user.create({
      data: {
        id,
        email,
        username,
        name,
        passwordHash,
        role,
        accountCode: accountCodeFor({ userId: id, role }),
        referredBy,
        referredAt,
      },
      select: { id: true, email: true, username: true, name: true, role: true },
    });
    createdUserId = user.id;

    const verification = await requestEmailVerification(user.id, email);
    if (!verification.ok) {
      await db.user.deleteMany({ where: { id: user.id, emailVerifiedAt: null } });
      return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
    }

    return NextResponse.json({
      ...user,
      verificationRequired: true,
      ...(process.env.NODE_ENV !== "production" && verification.localLink ? { verificationUrl: verification.localLink } : {}),
    }, { status: 201 });
  } catch (error) {
    if (createdUserId) {
      try {
        await db.user.deleteMany({ where: { id: createdUserId, emailVerifiedAt: null } });
      } catch {
        console.error("[api/auth/register] unable to clean up unverified account");
      }
    }
    if ((error as { code?: string }).code === "P2002") {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const field = Array.isArray(target) && target.includes("username") ? "username_taken" : "email_taken";
      return NextResponse.json({ error: field }, { status: 409 });
    }
    console.error("[api/auth/register]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
