import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartner } from "@/lib/partner-guard";
import { deletePartnerRecipe, updatePartnerRecipe } from "@/lib/repositories/partners";
import { isSafeMediaUrl } from "@/lib/safe-media-url";

/**
 * PHASE 3A — partner-owned recipe mutations (owner-checked).
 * PUT    /api/partner/recipes/[id] — edit own; reverts approvalStatus to pending
 * DELETE /api/partner/recipes/[id] — delete own
 */

const updateSchema = z.object({
  titleFa: z.string().trim().min(2).max(120).optional(),
  titleEn: z.string().trim().min(2).max(120).optional(),
  verticalId: z.string().trim().min(1).max(50).optional(),
  descriptionFa: z.string().trim().max(2000).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  image: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || isSafeMediaUrl(v), "invalid_media_url")
    .optional()
    .nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  difficulty: z.enum(["easy", "medium", "advanced"]).optional(),
  prepMin: z.number().int().min(0).max(6000).optional(),
  cookMin: z.number().int().min(0).max(6000).optional(),
});

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }
    const result = await updatePartnerRecipe(guard.partner.id, id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.error === "not_found" ? 404 : 409 });
    }
    return NextResponse.json({ ok: true, approvalStatus: "pending" });
  } catch (error) {
    console.error("[partner/recipes/id] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  try {
    const { id } = await params;
    const ok = await deletePartnerRecipe(guard.partner.id, id);
    if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[partner/recipes/id] delete error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
