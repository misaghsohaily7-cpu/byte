import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import {
  getAdminShopOrdersSummary,
  listAdminShopOrders,
} from "@/lib/repositories/shop-fulfillments";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { AdminOrdersClient } from "@/components/admin/admin-orders-client";
import { AdminForbidden } from "@/components/retro/admin-forbidden";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "سفارش‌ها — Admin Orders",
  robots: { index: false, follow: false },
};

export default async function AdminOrdersPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) {
    return <AdminForbidden page="/admin/orders" role={live?.role ?? null} />;
  }
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  const [initialOrders, initialSummary] = await Promise.all([
    listAdminShopOrders({ filter: "first_party", limit: 100 }),
    getAdminShopOrdersSummary(),
  ]);

  return (
    <div className="space-y-5">
      <AdminBilingualHeader
        kicker="BYTE SHOP · FULFILLMENT DESK"
        titleFa="مدیریت و ارسال سفارش‌ها"
        titleEn="Orders & Fulfillment Desk"
        subtitleFa="پردازش سفارش‌های مستقیم بایت، ثبت کد رهگیری و پیامک خودکار ارسال، و بررسی سفارش‌های نیازمند پیگیری"
        subtitleEn="Process BYTE first-party shipments, record carrier tracking with automated buyer SMS, and review flagged orders."
      />
      <AdminOrdersClient
        initialOrders={initialOrders}
        initialSummary={initialSummary}
        initialFilter="first_party"
      />
    </div>
  );
}
