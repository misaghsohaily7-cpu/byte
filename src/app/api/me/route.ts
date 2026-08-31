import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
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
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const [user, favCount, formulaCount, commentCount] = await Promise.all([
      db.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, email: true, name: true, role: true, createdAt: true },
      }),
      db.favorite.count({ where: { userId: session.user.id } }),
      db.savedFormula.count({ where: { userId: session.user.id } }),
      db.comment.count({ where: { authorId: session.user.id } }),
    ]);

    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      user,
      counts: { favorites: favCount, formulas: formulaCount, comments: commentCount },
    });
  } catch (error) {
    console.error("[api/me GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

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
      where: { id: session.user.id },
      data: { name: parsed.data.name },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
    return NextResponse.json(user);
  } catch (error) {
    console.error("[api/me PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
