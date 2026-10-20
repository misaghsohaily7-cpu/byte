import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVariationAuthor } from "@/lib/admin-guard";
import { deleteVariation, replaceFormula } from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";
import { MEASURE_MODE_ENUM, UNIT_ENUM } from "@/lib/units";

/**
 * /api/admin/variations/[vid] (R4b-1)
 *  PATCH  → meta/steps go through the recipe PATCH; THIS route handles the
 *           FORMULA replace ({ rows: [...] }) as one atomic sweep.
 *  DELETE → remove variation (items cascade)
 * UNIFIED QUANTITY MODEL: rows carry `unit` (default "g") and optional
 * measureMode/ratioLabel ride along in the same tx.
 */

const formulaSchema = z.object({
  rows: z
    .array(
      z.object({
        ingredientId: z.string().min(1),
        bakersPct: z.number().min(0).max(1000),
        isFlour: z.boolean(),
        isWater: z.boolean(),
        unit: z.enum(UNIT_ENUM).default("g"),
      }),
    )
    .max(60),
  measureMode: z.enum(MEASURE_MODE_ENUM).optional(),
  ratioLabel: z.string().trim().max(30).nullable().optional(),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ vid: string }> },
) {
  const { vid } = await params;
  const guard = await requireVariationAuthor(vid);
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = formulaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    await replaceFormula(vid, parsed.data.rows, {
      measureMode: parsed.data.measureMode,
      ratioLabel: parsed.data.ratioLabel,
    }, guard.role === "influencer");
    revalidateContent(); // recipe detail pages embed formula/grams
    return NextResponse.json({ ok: true, count: parsed.data.rows.length });
  } catch (error) {
    console.error("[api/admin/variations/[vid] PUT]", error);
    if (error instanceof Error && error.message === "publish_incomplete") {
      return NextResponse.json({ error: "publish_incomplete" }, { status: 409 });
    }
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ vid: string }> },
) {
  const { vid } = await params;
  const guard = await requireVariationAuthor(vid);
  if (!guard.ok) return guard.res;
  const ok = await deleteVariation(vid, guard.role === "influencer");
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  revalidateContent();
  return NextResponse.json({ ok: true });
}
