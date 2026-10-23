import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { requireLiveMe } from "@/lib/me-guard";
import { db } from "@/lib/db";

/**
 * GET  /api/me — BYTE.ID profile + shelf counts (C5-2).
 * PATCH /api/me — rename the display name (zod: 2–40 chars).
 *
 * Both are session-guarded: 401 when signed out, 500 on DB failure.
 * Error contract (JSON): { error: "code" } — invalid_input | server_error
 */

const nameSchema = z.object({
  name: z.string().trim().min(2).max(40),
});

export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  const sessionUserId = gate.userId;

  try {
    const [user, favCount, formulaCount, commentCount, paymentCount] = await Promise.all([
      db.user.findUnique({
        where: { id: sessionUserId },
        select: { id: true, email: true, username: true, name: true, role: true, createdAt: true },
      }),
      db.favorite.count({ where: { userId: sessionUserId } }),
      db.savedFormula.count({ where: { userId: sessionUserId } }),
      db.comment.count({ where: { authorId: sessionUserId } }),
      db.payment.count({ where: { userId: sessionUserId } }),
    ]);

    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      user,
      counts: { favorites: favCount, formulas: formulaCount, comments: commentCount, payments: paymentCount },
    });
  } catch (error) {
    console.error("[api/me GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  const sessionUserId = gate.userId;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = nameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const user = await db.user.update({
      where: { id: sessionUserId },
      data: { name: parsed.data.name },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
    return NextResponse.json(user);
  } catch (error) {
    console.error("[api/me PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
