import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { createTagFull, listTagsWithUsage } from "@/lib/repositories/taxonomy";
import { TAG_GROUP_VALUES } from "@/lib/tag-groups";

/**
 * /api/admin/tags (R4b-2) — GET list with usage counts / POST create
 * (the editor create-on-type also lands here). PATCH/DELETE on [id].
 */
export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    const tags = await listTagsWithUsage();
    return NextResponse.json({ tags });
  } catch (error) {
    console.error("[api/admin/tags GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  nameFa: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().max(60).optional(),
  slug: z.string().trim().max(60).optional(),
  group: z.enum(TAG_GROUP_VALUES).nullable().optional(),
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
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const id = await createTagFull(parsed.data);
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/tags POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
