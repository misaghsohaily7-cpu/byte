import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanelOrInfluencer } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { getStorage } from "@/lib/storage";

/**
 * /api/admin/media/[id] (R4c-1) — PATCH alt texts / DELETE (file + row).
 */
const patchSchema = z.object({
  altFa: z.string().max(300).nullable().optional(),
  altEn: z.string().max(300).nullable().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanelOrInfluencer();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const row = await db.media.update({
      where: { id },
      data: {
        ...(parsed.data.altFa !== undefined ? { altFa: parsed.data.altFa } : {}),
        ...(parsed.data.altEn !== undefined ? { altEn: parsed.data.altEn } : {}),
      },
    });
    return NextResponse.json({ ...row, createdAt: row.createdAt.toISOString() });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanelOrInfluencer();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  try {
    const row = await db.media.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const storage = getStorage();
    await storage.delete(row.key);
    await db.media.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/media DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
