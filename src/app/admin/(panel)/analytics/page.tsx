import type { Metadata } from "next";
import { AdminAnalyticsClient } from "@/components/admin/admin-analytics-client";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { getPanelViewer } from "@/lib/panel-viewer";
import { getAdminAnalyticsOverview } from "@/lib/repositories/admin-analytics";
import { isAdminRole } from "@/lib/repositories/users";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "آمار، کلیک و سئو — Admin Analytics & SEO",
  robots: { index: false, follow: false },
};

export default async function AdminAnalyticsPage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!isAdminRole(viewer.role)) {
    return <AdminForbidden page="/admin/analytics" role={viewer.role} />;
  }

  const data = await getAdminAnalyticsOverview(30);
  return <AdminAnalyticsClient data={data} />;
}
