import type { Metadata } from "next";
import Link from "next/link";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { getPanelViewer } from "@/lib/panel-viewer";
import { getPendingPartnerApplicationCount, listPendingApprovals } from "@/lib/repositories/partners";
import { isAdminRole, listVerificationQueue } from "@/lib/repositories/users";
import { ApprovalsClient } from "./approvals-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "بررسی و تأییدها — Admin Approvals & Verifications",
  robots: { index: false, follow: false },
};

export default async function AdminApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!isAdminRole(viewer.role)) {
    return <AdminForbidden page="/admin/approvals" role={viewer.role} />;
  }

  const [{ tab }, products, recipes, verifications, pendingPartnerApplications] = await Promise.all([
    searchParams,
    listPendingApprovals("products"),
    listPendingApprovals("recipes"),
    listVerificationQueue(),
    getPendingPartnerApplicationCount(),
  ]);

  const initialTab =
    tab === "recipes" || tab === "verifications" || tab === "products" ? tab : "products";

  return (
    <div className="space-y-4">
      <AdminBilingualHeader
        kicker="BYTE · MODERATION & VERIFICATION"
        titleFa="بررسی و تأیید محتوا و هویت‌ها"
        titleEn="Approvals & Verifications"
        subtitleFa="تأیید یا رد محصولات همکاران، دستورپخت‌ها و درخواست‌های تأیید هویت کریتورها در یک جا"
        subtitleEn="Review partner products, recipes and creator verification requests in one queue"
      />
      {pendingPartnerApplications > 0 && (
        <aside className="flex flex-wrap items-center justify-between gap-3 rounded-base border-2 border-brand bg-brand/10 p-3 shadow-hard-sm">
          <p className="font-body text-xs leading-relaxed">
            <strong>{pendingPartnerApplications} درخواست همکاری</strong> در انتظار بررسی است.
            <span className="mx-1 text-ink-soft">·</span>
            <span dir="ltr" className="font-mono text-[11px] text-ink-soft">
              ({pendingPartnerApplications} pending partner application{pendingPartnerApplications === 1 ? "" : "s"})
            </span>
          </p>
          <Link
            href="/admin/partners"
            className="pressable-sm inline-flex min-h-9 items-center rounded-base border-2 border-border bg-cream px-3 font-body text-xs font-bold text-ink"
          >
            بررسی درخواست‌ها · Review →
          </Link>
        </aside>
      )}
      <ApprovalsClient
        initialTab={initialTab}
        verifications={verifications}
        products={products.map((p) => ({
          id: p.id,
          nameFa: p.nameFa,
          nameEn: p.nameEn,
          slug: p.slug,
          image: p.image,
          priceFa: p.priceFa,
          partnerName: p.partner?.businessName ?? "—",
          createdAt: p.createdAt.toISOString(),
        }))}
        recipes={recipes.map((r) => ({
          id: r.id,
          nameFa: r.titleFa,
          nameEn: r.titleEn,
          slug: r.slug,
          image: r.image,
          priceFa: null,
          partnerName: r.partner?.businessName ?? "—",
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
