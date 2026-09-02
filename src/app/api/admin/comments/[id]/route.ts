import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteAdminComment,
  isCommentStatus,
  setCommentStatus,
} from "@/lib/repositories/comments";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/comments/[id] (R5a item 4) — moderation actions, panel-gated.
 *
 *   PATCH  { status: "published" | "hidden" }  → approve / hide
 *   DELETE                                    → remove permanently
 *
 * Both purge the full content surface afterwards (house revalidate engine —
 * public comment bands re-render without manual rebuilds). Error contract:
 * { error: "code" } with 404 for unknown ids.
 */

const patchSchema = z.object({ status: z.string().refine(isCommentStatus, "invalid_status") });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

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

  const { id } = await params;
  const target = await setCommentStatus(id, parsed.data.status);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
  revalidateContent();
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const ok = await deleteAdminComment(id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  revalidateContent();
  return NextResponse.json({ ok: true });
}
