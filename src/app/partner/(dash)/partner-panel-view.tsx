import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAdminMfaStatus } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { getPartnerSalesSummary } from "@/lib/repositories/shop-fulfillments";
import { isAdminRole } from "@/lib/repositories/users";
import { AdminPartnerPreviewBanner } from "@/components/panels/admin-partner-preview-banner";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { PartnerDashboard } from "./partner-dashboard";
import { PartnerStatusView } from "./partner-status-view";

const PARTNER_INCLUDE = {
  verticals: { select: { id: true, nameFa: true, nameEn: true } },
  _count: { select: { products: true, recipes: true } },
} as const;

export async function renderPartnerPanel(viewer: {
  userId: string;
  name: string | null;
  role: string;
}) {
  const isAdmin = isAdminRole(viewer.role);

  let partner = await db.partner.findUnique({
    where: { userId: viewer.userId },
    include: PARTNER_INCLUDE,
  });

  let adminPreview = false;

  if (!partner) {
    if (!isAdmin) redirect("/partner/apply");

    const session = await getServerSession(authOptions).catch(() => null);
    const mfaStatus = await getAdminMfaStatus(viewer.userId, session?.user?.adminSessionId);
    if (mfaStatus !== "verified") redirect("/admin/security");

    adminPreview = true;
    partner =
      (await db.partner.findFirst({
        where: { slug: "test-partner-kitchen", status: "approved" },
        include: PARTNER_INCLUDE,
      })) ??
      (await db.partner.findFirst({
        where: { status: "approved" },
        orderBy: { createdAt: "asc" },
        include: PARTNER_INCLUDE,
      }));

    if (!partner) {
      return (
        <>
          <AdminPartnerPreviewBanner />
          <div dir="rtl" className="mx-auto max-w-2xl px-4 py-12">
            <Surface variant="raised" className="space-y-4 p-6 text-center">
              <h1 className="font-display text-xl font-bold">هنوز هیچ همکار تأییدشده‌ای برای پیش‌نمایش ثبت نشده است</h1>
              <p className="text-sm text-ink-soft">
                از بخش «همکاران تجاری» در پنل مدیر می‌توانید درخواست‌ها را تأیید کنید یا فرم درخواست همکاری را ببینید.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild variant="mustard" size="sm">
                  <Link href="/admin/partners">مدیریت همکاران در پنل مدیر</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/partner/apply">مشاهده فرم درخواست همکاری</Link>
                </Button>
              </div>
            </Surface>
          </div>
        </>
      );
    }
  }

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

  const [approvedProducts, approvedRecipes, pendingProducts, pendingRecipes, sales] = await Promise.all([
    db.product.count({ where: { partnerId: partner.id, approvalStatus: "approved" } }),
    db.recipe.count({ where: { partnerId: partner.id, approvalStatus: "approved" } }),
    db.product.count({ where: { partnerId: partner.id, approvalStatus: "pending" } }),
    db.recipe.count({ where: { partnerId: partner.id, approvalStatus: "pending" } }),
    getPartnerSalesSummary(partner.id),
  ]);

  return (
    <>
      {adminPreview && <AdminPartnerPreviewBanner businessName={partner.businessName} />}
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
        sales={sales}
      />
    </>
  );
}
