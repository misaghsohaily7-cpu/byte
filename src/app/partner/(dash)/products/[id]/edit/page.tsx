import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireApprovedPartnerPage } from "@/lib/partner-guard";
import { PartnerProductForm } from "../../new/partner-product-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ویرایش محصول — Partner product",
  robots: { index: false, follow: false },
};

/**
 * /partner/products/[id]/edit (PHASE 3A) — owner-only product edit.
 * Editing an approved product reverts it to pending (documented rule).
 */
export default async function PartnerProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { partner } = await requireApprovedPartnerPage(
    `/partner/products/${encodeURIComponent(id)}/edit`,
  );

  const product = await db.product.findFirst({
    where: { id, partnerId: partner.id },
    select: {
      id: true,
      nameFa: true,
      nameEn: true,
      slug: true,
      blurbFa: true,
      blurbEn: true,
      priceFa: true,
      priceEn: true,
      image: true,
      verticalId: true,
      category: true,
      inStock: true,
      sku: true,
      approvalStatus: true,
    },
  });
  if (!product) notFound();

  return (
    <PartnerProductForm
      verticals={partner.verticals.map((v) => ({ id: v.id, nameFa: v.nameFa, nameEn: v.nameEn }))}
      product={product}
    />
  );
}
