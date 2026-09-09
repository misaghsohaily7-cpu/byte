import { NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "crypto";
import { requireAdmin } from "@/lib/admin-guard";
import { setUserPassword } from "@/lib/repositories/users";

/**
 * POST /api/admin/users/[id]/reset-password — ADMIN-ONLY.
 * Generates (or accepts) a new password: hashed with the existing bcrypt
 * cost-10 method, sessionVersion bumped (ALL of the user's sessions die),
 * outstanding reset tokens cleared.
 *
 * A GENERATED password is returned ONCE (plaintext never persists); an
 * admin-supplied password is never echoed back.
 *
 * Body: { password?: string } (8..72)
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found | server_error
 */

const bodySchema = z.object({
  password: z.string().min(8).max(72).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let generatedPassword: string | null = null;
  let password: string;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {}; // empty body = auto-generate
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  if (parsed.data.password) {
    password = parsed.data.password.trim();
    if (password.length < 8) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
  } else {
    generatedPassword = randomBytes(12).toString("base64url");
    password = generatedPassword;
  }

  let { id } = await params;
  id = id.trim();

  try {
    const result = await setUserPassword(id, password);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: result.code === "not_found" ? 404 : 500 });
    }
    return NextResponse.json({
      ok: true,
      user: result.user,
      ...(generatedPassword ? { generatedPassword } : {}),
    });
  } catch (error) {
    console.error("[api/admin/users/[id]/reset-password]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
