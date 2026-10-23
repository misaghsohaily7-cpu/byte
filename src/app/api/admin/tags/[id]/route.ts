import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { deleteTag, updateTag } from "@/lib/repositories/taxonomy";
import { TAG_GROUP_VALUES } from "@/lib/tag-groups";

/**
 * /api/admin/tags/[id] (R4b-2) — PATCH edit / DELETE with in-use policy:
 * deleting a tag in use requires { force: true } — the manager UI shows
 * the usage counts and the confirm modal carries the warning.
 */
const patchSchema = z.object({
  nameFa: z.string().trim().min(1).max(60).optional(),
  nameEn: z.string().trim().min(1).max(60).optional(),
  slug: z.string().trim().min(1).max(60).optional(),
  group: z.enum(TAG_GROUP_VALUES).nullable().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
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
  const ok = await updateTag(id, parsed.data);
  if (!ok) return NextResponse.json({ error: "slug_taken" }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  let force = false;
  try {
    const body = (await request.json()) as { force?: boolean };
    force = body.force === true;
  } catch {
    force = false;
  }
  const result = await deleteTag(id, force);
  if (result.ok) return NextResponse.json({ ok: true });
  if (result.reason === "in_use") {
    return NextResponse.json({ error: "in_use", usage: result.usage }, { status: 409 });
  }
  return NextResponse.json({ error: "not_found" }, { status: 404 });
}
