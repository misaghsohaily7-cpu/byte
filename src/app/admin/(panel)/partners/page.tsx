import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { getVerticals } from "@/data";
import { accountCodeFor } from "@/lib/account-identity";
import { authOptions } from "@/lib/auth";
import { getUserRole, isAdminRole } from "@/lib/repositories/users";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { listAdminPartners } from "@/lib/repositories/partners";
import { getPartnerSettlementOverview } from "@/lib/repositories/partner-settlements";
import { getAdminPartnerSettlementMap } from "@/lib/repositories/shop-fulfillments";
import { PartnersClient } from "./partners-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "همکاران تجاری — Admin Partners",
  robots: { index: false, follow: false },
};

export default async function AdminPartnersPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  const role = userId ? await getUserRole(userId) : null;
  if (!isAdminRole(role)) {
    return <AdminForbidden page="/admin/partners" role={role} />;
  }

  const [partners, settlements, settlementOverview, verticals] = await Promise.all([
    listAdminPartners("all"),
    getAdminPartnerSettlementMap(),
    getPartnerSettlementOverview(),
    getVerticals(),
  ]);
  return (
    <div className="space-y-4">
      <AdminBilingualHeader
        kicker="BYTE · PARTNERS"
        titleFa="همکاران تجاری"
        titleEn="Partners"
        subtitleFa="بررسی درخواست‌های همکاری · ساخت حساب پارتنر · کمیسیون · نشان اعتماد"
        subtitleEn="Provision partner accounts · commission · trust · suspension"
      />
      <PartnersClient
        verticals={verticals.map((v) => ({ id: v.id, nameFa: v.name_fa, nameEn: v.name_en }))}
        initialSettlementOverview={settlementOverview}
        initial={partners.map((p) => ({
          id: p.id,
          partnerCode: accountCodeFor({ userId: "", role: "user", partnerId: p.id }),
          businessName: p.businessName,
          slug: p.slug,
          status: p.status,
          commissionRate: p.commissionRate,
          isTrusted: p.isTrusted,
          createdAt: p.createdAt.toISOString(),
          ownerEmail: p.user.email,
          ownerName: p.user.name,
          verticals: p.verticals.map((v) => ({ id: v.id, nameEn: v.nameEn, nameFa: v.nameFa })),
          productCount: p._count.products,
          recipeCount: p._count.recipes,
          settlement: settlements[p.id],
        }))}
      />
    </div>
  );
}
