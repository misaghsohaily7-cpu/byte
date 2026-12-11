import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { PaymentReconciliationClient } from "@/components/admin/payment-reconciliation-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "صف پرداخت‌ها — Admin Payments", robots: { index: false, follow: false } };

export default async function AdminPaymentsPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) return <AdminForbidden page="/admin/payments" role={live?.role ?? null} />;
  if (!sessionVersionMatches(session?.user?.sver, live!)) redirect("/admin/login?expired=1");
  return (
    <div className="space-y-5">
      <AdminBilingualHeader
        kicker="BYTE.CLUB · OPERATIONS"
        titleFa="تطبیق و صف پرداخت‌ها"
        titleEn="Payment reconciliation"
        subtitleFa="بررسی پرداخت‌های در انتظار تأیید درگاه؛ اشتراک فقط پس از تأیید رسمی سرور فعال می‌شود."
        subtitleEn="Review checkouts whose provider result was not confirmed. A pending payment never grants membership; only a verified server response can settle it."
      />
      <PaymentReconciliationClient />
    </div>
  );
}
