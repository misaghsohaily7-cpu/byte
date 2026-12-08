import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteAdminProduct,
  getAdminProduct,
  updateAdminProduct,
  type ProductUpdateData,
} from "@/lib/repositories/products";
import { revalidateContent } from "@/lib/revalidate-content";
import { parseTomanAmountInput } from "@/lib/product-pricing";

/**
 * /api/admin/products/[id] (R4b-2) — GET full / PATCH (autosave + explicit)
 * / DELETE. sku uniqueness → 409 sku_taken.
 */

const patchSchema = z.object({
  nameFa: z.string().trim().min(2).max(140).optional(),
  nameEn: z.string().trim().min(2).max(140).optional(),
  slug: z.string().max(80).optional(),
  blurbFa: z.string().max(2000).optional(),
  blurbEn: z.string().max(2000).optional(),
  whyChoseFa: z.string().max(4000).nullable().optional(),
  whyChoseEn: z.string().max(4000).nullable().optional(),
  priceFa: z.string().max(60).nullable().optional(),
  priceEn: z.string().max(60).nullable().optional(),
  priceAmountToman: z.string().max(32).nullable().optional(),
  image: z.string().max(500).nullable().optional(),
  images: z.array(z.string().max(500)).max(12).optional(),
  verticalId: z.string().min(1).nullable().optional(),
  category: z.string().max(200).nullable().optional(),
  inStock: z.boolean().optional(),
  stockQuantity: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  sku: z.string().max(80).nullable().optional(),
  tagSlugs: z.array(z.string().max(80)).max(30).optional(),
  relatedRecipeIds: z.array(z.string().max(80)).max(50).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  isPro: z.boolean().optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const product = await getAdminProduct(id);
  if (!product) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ product });
}

export async function PATCH(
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
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { priceAmountToman: rawAmount, ...rest } = parsed.data;
  const priceAmountToman = rawAmount === undefined ? undefined : parseTomanAmountInput(rawAmount);
  if (rawAmount?.trim() && priceAmountToman === null) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const update: ProductUpdateData = {
      ...rest,
      ...(priceAmountToman !== undefined ? { priceAmountToman } : {}),
    };
    await updateAdminProduct(id, update, guard.userId);
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as Error).message === "sku_taken") {
      return NextResponse.json({ error: "sku_taken" }, { status: 409 });
    }
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    if ((error as Error).message === "stock_below_reserved") {
      return NextResponse.json({ error: "stock_below_reserved" }, { status: 409 });
    }
    console.error("[api/admin/products/[id] PATCH]", error);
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
  const ok = await deleteAdminProduct(id, guard.userId);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
