import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireApprovedPartnerPage } from "@/lib/partner-guard";
import { PartnerRecipeForm } from "../../new/partner-recipe-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ویرایش دستور — Partner recipe",
  robots: { index: false, follow: false },
};

/** /partner/recipes/[id]/edit (PHASE 3A) — owner-only; edit → pending. */
export default async function PartnerRecipeEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { partner } = await requireApprovedPartnerPage(
    `/partner/recipes/${encodeURIComponent(id)}/edit`,
  );

  const recipe = await db.recipe.findFirst({
    where: { id, partnerId: partner.id },
    select: {
      id: true,
      titleFa: true,
      titleEn: true,
      verticalId: true,
      descriptionFa: true,
      descriptionEn: true,
      image: true,
      category: true,
      difficulty: true,
      prepMin: true,
      cookMin: true,
      approvalStatus: true,
    },
  });
  if (!recipe) notFound();

  return (
    <PartnerRecipeForm
      verticals={partner.verticals.map((v) => ({ id: v.id, nameFa: v.nameFa, nameEn: v.nameEn }))}
      recipe={recipe}
    />
  );
}
