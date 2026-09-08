import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteRegistryTag,
  updateRegistryTag,
} from "@/lib/repositories/registry";

/**
 * /api/admin/registry/tags/[slug] (B5) — PUT names (slug IMMUTABLE — the
 * URL identifier and every content row's tagSlugs reference) / DELETE
 * with in-use safety (tagSlugs JSON caches + implicit m2m).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found |
 *   tag_in_use | server_error
 */

const putSchema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { slug } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = await updateRegistryTag(slug, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: 404 });
    }
    return NextResponse.json({ tag: result.tag });
  } catch (error) {
    console.error("[api/admin/registry/tags/[slug] PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { slug } = await params;
  try {
    const result = await deleteRegistryTag(slug);
    if (result.ok) return NextResponse.json({ ok: true });
    if (result.code === "tag_in_use") {
      return NextResponse.json(
        { error: result.code, usage: result.usage },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: result.code }, { status: 404 });
  } catch (error) {
    console.error("[api/admin/registry/tags/[slug] DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
