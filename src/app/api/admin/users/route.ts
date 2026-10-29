import { NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "crypto";
import { usernameSchema } from "@/lib/username";
import { isValidNewPassword } from "@/lib/password-policy";
import { emailTransport } from "@/lib/email/provider";
import { requestEmailVerification } from "@/lib/repositories/email-verification";
import { requireAdmin } from "@/lib/admin-guard";
import {
  CREATABLE_ROLES,
  createUserAdmin,
  isAssignableRole,
  listUsers,
  removeUnverifiedUser,
} from "@/lib/repositories/users";

/**
 * /api/admin/users — USER MANAGEMENT API. ADMIN-ONLY (requireAdmin —
 * live role + session-version gate).
 *
 * GET  ?q=<term> → { users: AdminUserRow[] }   (searchable table feed)
 * POST { name, email, role, password? } → 201 { user, generatedPassword? }
 *
 * Password auto-generation: when `password` is omitted, a strong random
 * one is generated server-side and RETURNED ONCE in `generatedPassword`
 * (same handler that hashes it — the plaintext never persists). An admin
 * SUPPLIED password is never echoed back.
 *
 * Security: live admin role + session-version gate (admin-guard.ts), zod
 * validation, bcrypt cost-10 hashing (identical method to every auth
 * flow), email uniqueness via the DB unique index (409 email_taken).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | email_taken | server_error
 */

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const q = new URL(request.url).searchParams.get("q") ?? undefined;
    const users = await listUsers(q);
    return NextResponse.json({ users });
  } catch (error) {
    console.error("[api/admin/users GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(40),
  email: z.string().email(),
  username: usernameSchema,
  /* Account access role is independent from creator participation. */
  role: z.enum(CREATABLE_ROLES),
  creatorEnabled: z.boolean().optional().default(false),
  password: z.string().refine(isValidNewPassword).optional(),
});

/** Strong auto-generated password (16 base64url chars ≈ 96 bits). */
function generatePassword(): string {
  return randomBytes(12).toString("base64url");
}

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success || !isAssignableRole(parsed.data.role)) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  if (!emailTransport()) return NextResponse.json({ error: "email_unavailable" }, { status: 503 });

  let createdUserId: string | null = null;
  try {
    const password = parsed.data.password ?? generatePassword();
    const generatedPassword = parsed.data.password ? null : password;

    const user = await createUserAdmin({
      email: parsed.data.email.trim().toLowerCase(),
      username: parsed.data.username,
      name: parsed.data.name.trim(),
      password,
      role: parsed.data.role as Parameters<typeof createUserAdmin>[0]["role"],
      creatorEnabled: parsed.data.creatorEnabled,
    });
    createdUserId = user.id;
    const verification = await requestEmailVerification(user.id, user.email);
    if (!verification.ok) {
      await removeUnverifiedUser(user.id);
      return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
    }
    return NextResponse.json(
      {
        user,
        verificationRequired: true,
        ...(generatedPassword ? { generatedPassword } : {}),
        ...(process.env.NODE_ENV !== "production" && verification.localLink ? { verificationUrl: verification.localLink } : {}),
      },
      { status: 201 },
    );
  } catch (error) {
    if (createdUserId) {
      try {
        await removeUnverifiedUser(createdUserId);
      } catch {
        console.error("[api/admin/users POST] unable to clean up unverified account");
      }
    }
    if ((error as { code?: string }).code === "P2002") {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const field = Array.isArray(target) && target.includes("username") ? "username_taken" : "email_taken";
      return NextResponse.json({ error: field }, { status: 409 });
    }
    console.error("[api/admin/users POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
