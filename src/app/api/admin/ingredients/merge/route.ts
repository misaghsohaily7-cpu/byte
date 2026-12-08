import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { mergeIngredients } from "@/lib/repositories/taxonomy";

const mergeSchema = z
  .object({
    sourceId: z.string().trim().min(1).max(80),
    targetId: z.string().trim().min(1).max(80),
  })
  .strict();

export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = mergeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const res = await mergeIngredients(parsed.data.sourceId, parsed.data.targetId);
    if (!res.ok) {
      return NextResponse.json(
        { error: res.reason },
        { status: res.reason === "not_found" ? 404 : 400 },
      );
    }
    return NextResponse.json(res);
  } catch (error) {
    console.error("[api/admin/ingredients/merge POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
