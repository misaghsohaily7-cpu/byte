import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createInitialAdmin, removeUnverifiedUser } from "@/lib/repositories/users";
import { usernameSchema } from "@/lib/username";
import { isValidNewPassword } from "@/lib/password-policy";
import { emailTransport } from "@/lib/email/provider";
import { requestEmailVerification } from "@/lib/repositories/email-verification";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp, bufferRequestBodyBounded } from "@/lib/request-security";

/**
 * POST /api/admin/setup — FIRST-RUN BOOTSTRAP (R4a).
 *
 * Resolves the parked owner-login issue (Task 32-d): the owner creates a
 * FRESH admin user through /admin/setup with click-by-click guidance.
 *
 * TWO gates, BOTH required:
 *   1. setupToken must match ADMIN_SETUP_TOKEN (env, gitignored .env —
 *      value delivered via chat only, never stored in repo/worklog).
 *      Compared timing-safely (sha256 + timingSafeEqual — no length leak).
 *   2. ZERO admins must exist (countAdmins() === 0). Once the first admin
 *      exists the endpoint locks PERMANENTLY — WordPress-style one-shot
 *      install page.
 *
 * Passwords are stored exactly as entered and use the same byte/length policy
 * as registration, reset and change-password. The login form preserves them.
 *
 * Error contract (JSON): { error: "code" }
 *   invalid_input | setup_token_invalid | setup_locked |
 *   email_taken | server_error
 */

const setupSchema = z.object({
  name: z.string().trim().min(2).max(40),
  email: z.string().email(),
  username: usernameSchema,
  password: z.string().refine(isValidNewPassword),
  setupToken: z.string().min(16),
});

function tokenMatches(provided: string): boolean {
  const expected = process.env.ADMIN_SETUP_TOKEN ?? "";
  if (!expected) return false;
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!emailTransport()) return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
  const ip = trustedClientIp(request.headers);
  const key = ip ? `admin-setup:${ip}` : "admin-setup:unattributed";
  if (!(await rateLimitAsync(key, 5, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const bounded = await bufferRequestBodyBounded(request, 16 * 1024);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error }, { status: bounded.status });

  let body: unknown;
  try {
    body = await bounded.request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  if (!tokenMatches(parsed.data.setupToken)) {
    return NextResponse.json({ error: "setup_token_invalid" }, { status: 401 });
  }

  const password = parsed.data.password;

  let createdUserId: string | null = null;
  try {
    const user = await createInitialAdmin({
      email: parsed.data.email.trim().toLowerCase(),
      username: parsed.data.username,
      name: parsed.data.name.trim(),
      password,
    });
    if (!user) return NextResponse.json({ error: "setup_locked" }, { status: 403 });
    createdUserId = user.id;
    const verification = await requestEmailVerification(user.id, user.email);
    if (!verification.ok) {
      await removeUnverifiedUser(user.id);
      return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
    }
    return NextResponse.json({
      ok: true,
      user,
      verificationRequired: true,
      ...(process.env.NODE_ENV !== "production" && verification.localLink ? { verificationUrl: verification.localLink } : {}),
    }, { status: 201 });
  } catch (error) {
    if (createdUserId) {
      try {
        await removeUnverifiedUser(createdUserId);
      } catch {
        console.error("[api/admin/setup] unable to clean up unverified admin");
      }
    }
    if ((error as { code?: string }).code === "P2002") {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const field = Array.isArray(target) && target.includes("username") ? "username_taken" : "email_taken";
      return NextResponse.json({ error: field }, { status: 409 });
    }
    console.error("[api/admin/setup]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
