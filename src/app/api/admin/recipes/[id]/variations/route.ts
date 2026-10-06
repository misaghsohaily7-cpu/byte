import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import { createVariation } from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";
import { MEASURE_MODE_ENUM } from "@/lib/units";

/**
 * POST /api/admin/recipes/[id]/variations (R4b-1) — add an empty variation
 * card to the recipe (draft-only defaults; unique slug within the recipe).
 * UNIFIED QUANTITY MODEL: measureMode optional — the server derives the
 * default from the recipe's vertical (bakery/pastry → bakers, cooking/
 * health → standard, coffee/drinks → ratio) when the client omits it.
 */

const schema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(80).optional(),
  measureMode: z.enum(MEASURE_MODE_ENUM).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const guard = await requireRecipeAuthor(id);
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
    const v = await createVariation(id, parsed.data);
    revalidateContent(); // variation count chip on lists
    return NextResponse.json(v, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error("[api/admin/recipes/[id]/variations POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
