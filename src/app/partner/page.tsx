import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPartnerByUserId } from "@/lib/repositories/partners";
import { PartnerDashboard } from "./partner-dashboard";
import { PartnerStatusView } from "./partner-status-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "داشبورد همکار — Partner dashboard",
  robots: { index: false, follow: false },
};

/**
 * /partner (PHASE 3A) — the partner hub.
 *   anonymous            → /partner/apply (which bounces to login)
 *   no Partner row       → /partner/apply
 *   pending/rejected/suspended → honest status view (no write access)
 *   approved             → dashboard (profile + my products + my recipes)
 */
export default async function PartnerHomePage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/partner/apply");

  const partner = await getPartnerByUserId(userId);
  if (!partner) redirect("/partner/apply");

  if (partner.status !== "approved") {
    return (
      <PartnerStatusView
        status={partner.status}
        businessName={partner.businessName}
        isFaUser
      />
    );
  }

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
    />
  );
}
