import type { Metadata } from "next";
import { requireApprovedPartnerPage } from "@/lib/partner-guard";
import { PartnerRecipeForm } from "./partner-recipe-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ثبت دستور — Partner recipe",
  robots: { index: false, follow: false },
};

/** /partner/recipes/new (PHASE 3A) — submit a recipe for review. */
export default async function PartnerRecipeNewPage() {
  const { partner } = await requireApprovedPartnerPage("/partner/recipes/new");

  return (
    <PartnerRecipeForm
      verticals={partner.verticals.map((v) => ({ id: v.id, nameFa: v.nameFa, nameEn: v.nameEn }))}
    />
  );
}
