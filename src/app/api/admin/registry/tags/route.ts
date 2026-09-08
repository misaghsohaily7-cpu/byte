import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  createRegistryTag,
  listRegistryTags,
} from "@/lib/repositories/registry";

/**
 * /api/admin/registry/tags (B5) — GET list (with usage counts) / POST
 * create. Guarded by requirePanel(); zod-validated.
 *
 * Natural-key rules: the slug is set EXACTLY as provided on create (no
 * auto-suffixing) and is IMMUTABLE afterwards — PUT /tags/[slug] edits
 * names only.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | slug_taken | server_error
 */

const createSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/, "invalid_slug"),
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
});

export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    return NextResponse.json({ tags: await listRegistryTags() });
  } catch (error) {
    console.error("[api/admin/registry/tags GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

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
    const result = await createRegistryTag(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: 409 });
    }
    return NextResponse.json({ tag: result.tag }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/registry/tags POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
