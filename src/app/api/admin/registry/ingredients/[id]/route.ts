import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteRegistryIngredient,
  updateRegistryIngredient,
} from "@/lib/repositories/registry";
import { INGREDIENT_TYPES } from "@/lib/repositories/registry";

/**
 * /api/admin/registry/ingredients/[id] (B5) — PUT fields (the natural-key
 * id is IMMUTABLE — FormulaItem rows and the Bread Builder reference it) /
 * DELETE with FormulaItem in-use safety.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found |
 *   ingredient_in_use | server_error
 */

const putSchema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  type: z.enum(INGREDIENT_TYPES),
  waterFactor: z.number().min(0).max(2),
  unit: z.string().max(20).nullable(),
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
    const result = await updateRegistryIngredient(id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: 404 });
    }
    return NextResponse.json({ ingredient: result.ingredient });
  } catch (error) {
    console.error("[api/admin/registry/ingredients/[id] PUT]", error);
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
    const result = await deleteRegistryIngredient(id);
    if (result.ok) return NextResponse.json({ ok: true });
    if (result.code === "ingredient_in_use") {
      return NextResponse.json(
        { error: result.code, usageCount: result.usageCount },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: result.code }, { status: 404 });
  } catch (error) {
    console.error("[api/admin/registry/ingredients/[id] DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
