import { NextResponse } from "next/server";
import { z } from "zod";
import { headers } from "next/headers";
import { requireLiveMe } from "@/lib/me-guard";
import { db } from "@/lib/db";
import { logError } from "@/lib/logger";

/**
 * /api/me/favorites — server mirror of the favorites shelf (C5-2).
 *
 * GET   → [{ contentType, contentId }]
 * POST  → { mode: "toggle", type, id }   → flip one entry, return { on }
 *         { mode: "set", type, id, on }    → idempotently set one entry
 *         { mode: "remove", type, id }   → delete one entry
 *         { mode: "clear" }              → wipe the user's shelf
 *         { mode: "merge", items: […] }  → union-add (skip duplicates), return all
 * DELETE → ?type=recipe|product|article&id=slug  → delete one entry (P2 verb)
 *
 * Sign-in merges local→server; signed-in item changes use idempotent
 * desired-state writes so overlapping add/remove requests cannot flip state.
 * Error contract (JSON): { error: "code" } — invalid_input | server_error
 */

const favType = z.enum(["recipe", "product", "article"]);
const favItem = z.object({ type: favType, id: z.string().trim().min(1).max(120) });
const delQuery = z.object({
  type: favType,
  id: z.string().trim().min(1).max(120),
});

const bodySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("toggle"), type: favType, id: favItem.shape.id }),
  z.object({ mode: z.literal("set"), type: favType, id: favItem.shape.id, on: z.boolean() }),
  z.object({ mode: z.literal("remove"), type: favType, id: favItem.shape.id }),
  z.object({ mode: z.literal("clear") }),
  z.object({ mode: z.literal("merge"), items: z.array(favItem).max(500) }),
]);

async function guard() {
  const gate = await requireLiveMe();
  if (!gate.ok) return null;
  return gate.userId;
}

export async function GET() {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const rows = await db.favorite.findMany({
      where: { userId },
      select: { contentType: true, contentId: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json(rows);
  } catch (error) {
    logError("[api/me/favorites GET]", error, {
      requestId: (await headers()).get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const parsed = delQuery.safeParse({
    type: url.searchParams.get("type") ?? "",
    id: url.searchParams.get("id") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    await db.favorite.deleteMany({
      where: { userId, contentType: parsed.data.type, contentId: parsed.data.id },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logError("[api/me/favorites DELETE]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const userId = await guard();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const data = parsed.data;

  try {
    switch (data.mode) {
      case "set": {
        const where = { userId_contentType_contentId: { userId, contentType: data.type, contentId: data.id } };
        if (data.on) {
          await db.favorite.upsert({
            where,
            create: { userId, contentType: data.type, contentId: data.id },
            update: {},
          });
        } else {
          await db.favorite.deleteMany({
            where: { userId, contentType: data.type, contentId: data.id },
          });
        }
        return NextResponse.json({ on: data.on });
      }
      case "toggle": {
        const where = { userId_contentType_contentId: { userId, contentType: data.type, contentId: data.id } };
        const existing = await db.favorite.findUnique({ where });
        if (existing) {
          await db.favorite.delete({ where: { id: existing.id } });
          return NextResponse.json({ on: false });
        }
        await db.favorite.create({ data: { userId, contentType: data.type, contentId: data.id } });
        return NextResponse.json({ on: true });
      }
      case "remove": {
        await db.favorite.deleteMany({
          where: { userId, contentType: data.type, contentId: data.id },
        });
        return NextResponse.json({ ok: true });
      }
      case "clear": {
        await db.favorite.deleteMany({ where: { userId } });
        return NextResponse.json({ ok: true });
      }
      case "merge": {
        /* PostgreSQL supports skipDuplicates: one bulk insert is safe under
           concurrent sign-ins because the unique key is enforced in the DB. */
        const uniqueItems = [
          ...new Map(data.items.map((item) => [`${item.type}\u0000${item.id}`, item])).values(),
        ];
        if (uniqueItems.length) {
          await db.favorite.createMany({
            data: uniqueItems.map((item) => ({
              userId,
              contentType: item.type,
              contentId: item.id,
            })),
            skipDuplicates: true,
          });
        }
        const rows = await db.favorite.findMany({
          where: { userId },
          select: { contentType: true, contentId: true },
          orderBy: { createdAt: "asc" },
        });
        return NextResponse.json(rows);
      }
    }
  } catch (error) {
    logError("[api/me/favorites POST]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
