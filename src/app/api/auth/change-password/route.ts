import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { changeUserPassword } from "@/lib/repositories/users";

/**
 * POST /api/auth/change-password (R5a) — session required.
 * Body: { currentPassword, newPassword (8..72, trimmed server-side) }.
 * On success: re-hashed + sessionVersion bumps — OTHER sessions bounce off
 * admin//me; the current session survives via the jwt update() refresh.
 * H2 — rate limit: 5 attempts / 15 min / user (current-password brute force).
 */
const schema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72),
});

export async function POST(request: Request) {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!rateLimit(`change-pw:${userId}`, 5, 15 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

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

  try {
    const result = await changeUserPassword(
      userId,
      parsed.data.currentPassword,
      parsed.data.newPassword.trim(),
    );
    if (result.ok) return NextResponse.json({ ok: true });
    if (result.reason === "wrong_current") {
      return NextResponse.json(
        {
          error: "wrong_current",
          message_fa: "رمز فعلی درست نیست.",
          message_en: "Current password is incorrect.",
        },
        { status: 403 },
      );
    }
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  } catch (error) {
    console.error("[api/auth/change-password]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
