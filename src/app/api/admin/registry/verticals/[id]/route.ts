import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteRegistryVertical,
  updateRegistryVertical,
  VERTICAL_COLOR_TOKENS,
} from "@/lib/repositories/registry";

/**
 * /api/admin/registry/verticals/[id] (B5) — PUT fields (the natural-key id
 * is IMMUTABLE — recipes/articles/products reference it) / DELETE with
 * content-usage safety.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found |
 *   vertical_in_use | server_error
 */

const putSchema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  color: z.enum(VERTICAL_COLOR_TOKENS),
  taglineFa: z.string().max(200),
  taglineEn: z.string().max(200),
  // ONT1 — bilingual hero subtitle (nullable, ≤160 — SUBTITLE_MAX)
  subtitleFa: z.string().trim().max(160).nullish(),
  subtitleEn: z.string().trim().max(160).nullish(),
});

export async function PUT(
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
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = await updateRegistryVertical(id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: 404 });
    }
    return NextResponse.json({ vertical: result.vertical });
  } catch (error) {
    console.error("[api/admin/registry/verticals/[id] PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { id } = await params;
  try {
    const result = await deleteRegistryVertical(id);
    if (result.ok) return NextResponse.json({ ok: true });
    if (result.code === "vertical_in_use") {
      return NextResponse.json(
        { error: result.code, usage: result.usage },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: result.code }, { status: 404 });
  } catch (error) {
    console.error("[api/admin/registry/verticals/[id] DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
