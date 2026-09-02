import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { replaceFormula } from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * PUT /api/admin/variations/[vid]/formula (R4b-1) — replace the variation's
 * formula rows as ONE atomic sweep (delete-all + create-many in a tx, order
 * = array index). Explicit save only — the editor never autosaves rows.
 */
const formulaSchema = z.object({
  rows: z
    .array(
      z.object({
        ingredientId: z.string().min(1),
        bakersPct: z.number().min(0).max(1000),
        isFlour: z.boolean(),
        isWater: z.boolean(),
      }),
    )
    .max(60),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ vid: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { vid } = await params;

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
    await replaceFormula(vid, parsed.data.rows);
    revalidateContent(); // recipe detail pages embed formula/grams
    return NextResponse.json({ ok: true, count: parsed.data.rows.length });
  } catch (error) {
    console.error("[api/admin/variations/[vid]/formula PUT]", error);
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
