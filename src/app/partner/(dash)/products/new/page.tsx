import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPartnerByUserId } from "@/lib/repositories/partners";
import { PartnerProductForm } from "./partner-product-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ثبت محصول — Partner product",
  robots: { index: false, follow: false },
};

/** /partner/products/new (PHASE 3A) — submit a product for review. */
export default async function PartnerProductNewPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/partner/apply");
  const partner = await getPartnerByUserId(userId);
  if (!partner || partner.status !== "approved") redirect("/partner");

  return (
    <PartnerProductForm
      verticals={partner.verticals.map((v) => ({ id: v.id, nameFa: v.nameFa, nameEn: v.nameEn }))}
    />
  );
}
