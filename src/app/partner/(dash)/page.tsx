import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { PartnerDashboard } from "./partner-dashboard";
import { PartnerStatusView } from "./partner-status-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "داشبورد همکار — Partner dashboard",
  robots: { index: false, follow: false },
};

/**
 * /partner (PHASE 3A-UX) — the partner hub inside the (dash) chrome.
 *   anonymous            → /partner/apply (which bounces to login)
 *   no Partner row       → /partner/apply
 *   pending/rejected/suspended → honest status view (no write access)
 *   approved             → dashboard (profile, quick stats, public link,
 *                          quick actions — full lists live on the subpages)
 */
export default async function PartnerHomePage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/partner/apply");

  const partner = await db.partner.findUnique({
    where: { userId },
    include: {
      verticals: { select: { id: true, nameFa: true, nameEn: true } },
      _count: { select: { products: true, recipes: true } },
    },
  });
  if (!partner) redirect("/partner/apply");

  if (partner.status !== "approved") {
    return (
      <PartnerStatusView
        status={partner.status}
        businessName={partner.businessName}
        reviewNote={partner.reviewNote}
        statusChangedAt={partner.statusChangedAt}
      />
    );
  }

  // Quick stats read the same visibility rule the public layer uses, so the
  // numbers match what shoppers actually see (approved content only).
  // P2 — the stats row shows approved AND pending for both kinds.
  const [approvedProducts, approvedRecipes, pendingProducts, pendingRecipes] = await Promise.all([
    db.product.count({ where: { partnerId: partner.id, approvalStatus: "approved" } }),
    db.recipe.count({ where: { partnerId: partner.id, approvalStatus: "approved" } }),
    db.product.count({ where: { partnerId: partner.id, approvalStatus: "pending" } }),
    db.recipe.count({ where: { partnerId: partner.id, approvalStatus: "pending" } }),
  ]);

  return (
    <PartnerDashboard
      partner={{
        id: partner.id,
        businessName: partner.businessName,
        slug: partner.slug,
        bioFa: partner.bioFa,
        bioEn: partner.bioEn,
        logoUrl: partner.logoUrl,
        website: partner.website,
        instagram: partner.instagram,
        commissionRate: partner.commissionRate,
        isTrusted: partner.isTrusted,
        verticals: partner.verticals.map((v) => ({ id: v.id, nameFa: v.nameFa, nameEn: v.nameEn })),
      }}
      counts={{
        products: partner._count.products,
        recipes: partner._count.recipes,
        approvedProducts,
        approvedRecipes,
        pendingProducts,
        pendingRecipes,
      }}
    />
  );
}
