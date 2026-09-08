import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  createRegistryIngredient,
  listRegistryIngredients,
} from "@/lib/repositories/registry";
import { INGREDIENT_TYPES } from "@/lib/repositories/registry";

/**
 * /api/admin/registry/ingredients (B5) — GET list (with FormulaItem usage
 * counts) / POST create with an EXPLICIT natural-key id (immutable after
 * creation; PUT /ingredients/[id] edits fields only).
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | id_taken | server_error
 */

const createSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/, "invalid_id"),
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  type: z.enum(INGREDIENT_TYPES),
  waterFactor: z.number().min(0).max(2).default(1.0),
  unit: z.string().max(20).nullable().default(null),
});

export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    return NextResponse.json({ ingredients: await listRegistryIngredients() });
  } catch (error) {
    console.error("[api/admin/registry/ingredients GET]", error);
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
    const result = await createRegistryIngredient(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.code }, { status: 409 });
    }
    return NextResponse.json({ ingredient: result.ingredient }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/registry/ingredients POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
