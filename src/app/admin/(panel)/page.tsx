import type { Metadata } from "next";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { getAdminDashboardPulse } from "@/lib/repositories/admin-analytics";
import { getDashboardStats, getRecentlyEdited } from "@/lib/repositories/admin-stats";
import { AdminDashboardClient } from "@/components/admin/admin-dashboard-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پنل مدیریت بایت — Admin", robots: { index: false, follow: false } };

export default async function AdminDashboardPage() {
  const t0 = Date.now();
  const [stats, recent, pulse] = await Promise.all([
    getDashboardStats(),
    getRecentlyEdited(8),
    getAdminDashboardPulse(),
  ]);
  console.log(
    `[admin] dashboard render ${Date.now() - t0}ms · 2 DB queries (+1 layout gate)`,
  );

  const liveToolsCount = CALCULATORS.filter((c) => c.status === "live").length + 1;

  return <AdminDashboardClient stats={stats} recent={recent} liveToolsCount={liveToolsCount} pulse={pulse} />;
}
