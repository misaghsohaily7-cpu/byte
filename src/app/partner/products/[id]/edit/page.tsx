import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPartnerByUserId } from "@/lib/repositories/partners";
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
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/partner/apply");
  const partner = await getPartnerByUserId(userId);
  if (!partner || partner.status !== "approved") redirect("/partner");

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
