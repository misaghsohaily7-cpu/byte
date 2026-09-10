import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartner } from "@/lib/partner-guard";
import { createPartnerProduct, listPartnerProducts } from "@/lib/repositories/partners";

/**
 * PHASE 3A — partner product surface (requirePartner = approved only).
 * GET  /api/partner/products        — own products with moderation badges
 * POST /api/partner/products        — create; lands approvalStatus="pending"
 */

const createSchema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(80).optional(),
  blurbFa: z.string().trim().max(1000).optional(),
  blurbEn: z.string().trim().max(1000).optional(),
  priceFa: z.string().trim().max(50).optional().nullable(),
  priceEn: z.string().trim().max(50).optional().nullable(),
  image: z.string().trim().max(300).optional().nullable(),
  verticalId: z.string().trim().max(50).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  inStock: z.boolean().optional(),
  sku: z.string().trim().max(80).optional().nullable(),
});

export async function GET() {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;
  const products = await listPartnerProducts(guard.partner.id);
  return NextResponse.json({ products });
}

export async function POST(request: Request) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  try {
    const body = await request.json().catch(() => null);
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }
    const result = await createPartnerProduct(guard.partner.id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("[partner/products] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
