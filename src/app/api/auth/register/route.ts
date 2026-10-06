import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { canReferToday, findReferrerByCode } from "@/lib/repositories/referrals";

/**
 * POST /api/auth/register — BYTE.ID account creation (C5-1).
 *
 * Staff policy (R1-2):
 *   - "staff" is granted ONLY to emails on the ADMIN_EMAILS allow-list
 *     (comma separated env var). There is NO positional bootstrap —
 *     registration order must never decide privilege.
 * Everything else is a plain "user".
 *
 * H2 — rate limit: 5 registrations / 10 min / IP (signup-spam hardening).
 *
 * Error contract (JSON): { error: "code" }
 *   invalid_input | email_taken | rate_limited | server_error
 */

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(40),
  password: z.string().min(8).max(72),
  /* I7 — optional referral code (attaches the first verified referrer only) */
  ref: z.string().trim().max(32).optional(),
});

/** first forwarded hop → best-effort client IP (dev: "local") */
function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export async function POST(request: Request) {
  if (!rateLimit(`register:${clientKey(request)}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const name = parsed.data.name.trim();
  const password = parsed.data.password;

  try {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "email_taken" }, { status: 409 });
    }

    // R1-2: allow-list ONLY — registration order never grants privilege.
    const role = adminEmails().includes(email) ? "staff" : "user";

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
    const user = await db.user.create({
      data: { email, name, passwordHash, role, referredBy, referredAt },
      select: { id: true, email: true, name: true, role: true },
    });

    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    console.error("[api/auth/register]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
