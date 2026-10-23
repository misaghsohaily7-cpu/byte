import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { countAdmins, createUserAdmin } from "@/lib/repositories/users";
import { usernameSchema } from "@/lib/username";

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
 * Password hygiene: value is TRIMMED before hashing (the Task 32-c root
 * cause was an invisible trailing space in a pasted password — the admin
 * surface kills that class of failure at creation time).
 *
 * Error contract (JSON): { error: "code" }
 *   invalid_input | setup_token_invalid | setup_locked |
 *   email_taken | server_error
 */

const setupSchema = z.object({
  name: z.string().trim().min(2).max(40),
  email: z.string().email(),
  username: usernameSchema,
  password: z.string().min(8).max(72),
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
  let body: unknown;
  try {
    body = await request.json();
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

  if ((await countAdmins()) !== 0) {
    return NextResponse.json({ error: "setup_locked" }, { status: 403 });
  }

  // clipboard hygiene — see module docblock
  const password = parsed.data.password.trim();
  if (password.length < 8) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const user = await createUserAdmin({
      email: parsed.data.email.trim().toLowerCase(),
      username: parsed.data.username,
      name: parsed.data.name.trim(),
      password,
      role: "admin",
    });
    return NextResponse.json({ ok: true, user }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const field = Array.isArray(target) && target.includes("username") ? "username_taken" : "email_taken";
      return NextResponse.json({ error: field }, { status: 409 });
    }
    console.error("[api/admin/setup]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
