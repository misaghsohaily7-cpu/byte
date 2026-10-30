import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { setRecipePublish } from "@/lib/repositories/recipes";

/**
 * POST /api/admin/recipes/[id]/publish (R4b-1)
 * Body: { locale: "fa" | "en" | "all", action: "publish" | "unpublish" }
 * → sets per-locale status + master visibility, fires the revalidate
 *   engine DIRECTLY (no self-HTTP), returns { published, statuses, touched }.
 */

const schema = z.object({
  locale: z.enum(["fa", "en", "all"]),
  action: z.enum(["publish", "unpublish"]),
});

export async function POST(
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
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const outcome = await setRecipePublish(id, parsed.data.locale, parsed.data.action, guard.userId);
    if (!outcome) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(outcome);
  } catch (error) {
    if (error instanceof Error && error.message === "publish_incomplete") {
      return NextResponse.json({ error: "publish_incomplete" }, { status: 409 });
    }
    console.error("[api/admin/recipes/[id]/publish]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
