import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartner } from "@/lib/partner-guard";
import { deletePartnerProduct, updatePartnerProduct } from "@/lib/repositories/partners";
import { isSafeMediaUrl } from "@/lib/safe-media-url";

/**
 * PHASE 3A — partner-owned product mutations (owner-checked).
 * PUT    /api/partner/products/[id] — edit own; reverts approvalStatus to pending
 * DELETE /api/partner/products/[id] — delete own
 */

const updateSchema = z.object({
  nameFa: z.string().trim().min(1).max(120).optional(),
  nameEn: z.string().trim().min(1).max(120).optional(),
  blurbFa: z.string().trim().max(1000).optional(),
  blurbEn: z.string().trim().max(1000).optional(),
  priceFa: z.string().trim().max(50).optional().nullable(),
  priceEn: z.string().trim().max(50).optional().nullable(),
  image: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || isSafeMediaUrl(v), "invalid_media_url")
    .optional()
    .nullable(),
  verticalId: z.string().trim().max(50).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  inStock: z.boolean().optional(),
  sku: z.string().trim().max(80).optional().nullable(),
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
    const result = await updatePartnerProduct(guard.partner.id, id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.error === "not_found" ? 404 : 409 });
    }
    return NextResponse.json({ ok: true, approvalStatus: "pending" });
  } catch (error) {
    console.error("[partner/products/id] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  try {
    const { id } = await params;
    const ok = await deletePartnerProduct(guard.partner.id, id);
    if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[partner/products/id] delete error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
