import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { createTag } from "@/lib/repositories/recipes";

/**
 * POST /api/admin/tags (R4b-1) — create-on-type from the editor's tag
 * multiselect. Full tags manager (CRUD + in-use warnings) = R4b-2.
 */
const schema = z.object({
  nameFa: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().max(60).optional(),
  slug: z.string().trim().max(60).optional(),
});

export async function POST(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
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
    const tag = await createTag(parsed.data);
    return NextResponse.json(tag, { status: 201 });
  } catch (error) {
    console.error("[api/admin/tags POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
