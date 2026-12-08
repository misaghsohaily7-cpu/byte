import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  getAdminProductByRef,
  isProductSkuTaken,
  updateAdminProduct,
  type ProductUpdateData,
} from "@/lib/repositories/products";
import { revalidateContent } from "@/lib/revalidate-content";
import { parseTomanAmountInput } from "@/lib/product-pricing";

/**
 * PUT /api/admin/products/[id]/edit (B4) — simple product editor save.
 *
 * The [id] dynamic segment name is forced by the pre-existing R4b product
 * routes (Next.js forbids two different dynamic names at the same level);
 * the VALUE this route receives is the product SLUG (cuid ids resolve too
 * via getAdminProductByRef). The slug itself is NOT an accepted field —
 * the URL identifier cannot change here.
 *
 * NOTE: the Product model has NO SEO meta columns (metaTitle and
 * metaDescription fields) — those fields would require a schema change
 * and are deliberately absent from this editor (B4 scope).
 *
 * Guard: requirePanel() — session identity + LIVE panel role + session
 * version (same pattern as every other admin API).
 *
 * SKU uniqueness is pre-checked here (409 sku_conflict); the repository's
 * P2002 → "sku_taken" path is mapped to the same code as a backstop.
 *
 * After a successful write the established revalidateContent() engine
 * purges the full public content surface, scoped to the product's tags.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found |
 *   sku_conflict | server_error
 */

const editSchema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  blurbFa: z.string().max(2000),
  blurbEn: z.string().max(2000),
  priceFa: z.string().max(200).nullable(),
  priceEn: z.string().max(200).nullable(),
  priceAmountToman: z.string().max(32).nullable().optional(),
  image: z.string().max(500).nullable(),
  whyChoseFa: z.string().max(2000).nullable(),
  whyChoseEn: z.string().max(2000).nullable(),
  inStock: z.boolean(),
  stockQuantity: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  sku: z.string().max(80).nullable(),
  images: z.array(z.string().min(1).max(500)).max(20),
  category: z.string().max(200).nullable(),
  /* U — publish moved to the shared EditorShell header; the island no
     longer sends it. Optional = leave the stored value untouched. */
  published: z.boolean().optional(),
  isPro: z.boolean(),
  verticalId: z.string().min(1).max(80).nullable(),
  tagSlugs: z.array(z.string().min(1).max(80)).max(30),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  /* U — product SEO.DAT (schema columns exist; mirrors Recipe/Article) */
  metaTitleFa: z.string().max(200).nullable(),
  metaTitleEn: z.string().max(200).nullable(),
  metaDescriptionFa: z.string().max(400).nullable(),
  metaDescriptionEn: z.string().max(400).nullable(),
});

/** gallery sanitizer — trim, drop empties, dedupe (same rules as the public mapper's expectations) */
function sanitizeGallery(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { id: ref } = await params;
  const product = await getAdminProductByRef(ref);
  if (!product) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const priceAmountToman = parsed.data.priceAmountToman === undefined
    ? undefined
    : parseTomanAmountInput(parsed.data.priceAmountToman);
  if (parsed.data.priceAmountToman?.trim() && priceAmountToman === null) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const d = parsed.data;

    // SKU uniqueness — explicit pre-check; only when the SKU actually changes
    if (d.sku && d.sku !== product.sku && (await isProductSkuTaken(d.sku, product.id))) {
      return NextResponse.json({ error: "sku_conflict" }, { status: 409 });
    }

    const data: ProductUpdateData = {
      nameFa: d.nameFa,
      nameEn: d.nameEn,
      blurbFa: d.blurbFa,
      blurbEn: d.blurbEn,
      priceFa: d.priceFa,
      priceEn: d.priceEn,
      ...(priceAmountToman !== undefined ? { priceAmountToman } : {}),
      image: d.image,
      whyChoseFa: d.whyChoseFa,
      whyChoseEn: d.whyChoseEn,
      inStock: d.inStock,
      ...(d.stockQuantity !== undefined ? { stockQuantity: d.stockQuantity } : {}),
      sku: d.sku,
      images: sanitizeGallery(d.images),
      category: d.category,
      published: d.published,
      isPro: d.isPro,
      verticalId: d.verticalId,
      tagSlugs: d.tagSlugs,
      ...(d.relatedToolIds !== undefined ? { relatedToolIds: d.relatedToolIds } : {}),
      metaTitleFa: d.metaTitleFa,
      metaTitleEn: d.metaTitleEn,
      metaDescriptionFa: d.metaDescriptionFa,
      metaDescriptionEn: d.metaDescriptionEn,
    };

    const ok = await updateAdminProduct(product.id, data, guard.userId);
    if (!ok) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateContent({ tags: d.tagSlugs });

    return NextResponse.json({
      product: {
        id: product.id,
        slug: product.slug,
        published: d.published,
      },
    });
  } catch (error) {
    if ((error as Error).message === "sku_taken") {
      return NextResponse.json({ error: "sku_conflict" }, { status: 409 });
    }
    if ((error as Error).message === "stock_below_reserved") {
      return NextResponse.json({ error: "stock_below_reserved" }, { status: 409 });
    }
    console.error("[api/admin/products/[id]/edit PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
