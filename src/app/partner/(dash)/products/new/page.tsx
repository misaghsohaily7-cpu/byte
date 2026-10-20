import type { Metadata } from "next";
import { requireApprovedPartnerPage } from "@/lib/partner-guard";
import { PartnerProductForm } from "./partner-product-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ثبت محصول — Partner product",
  robots: { index: false, follow: false },
};

/** /partner/products/new (PHASE 3A) — submit a product for review. */
export default async function PartnerProductNewPage() {
  const { partner } = await requireApprovedPartnerPage("/partner/products/new");

  return (
    <PartnerProductForm
      verticals={partner.verticals.map((v) => ({ id: v.id, nameFa: v.nameFa, nameEn: v.nameEn }))}
    />
  );
}
