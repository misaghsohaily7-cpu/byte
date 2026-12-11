import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getPanelViewer } from "@/lib/panel-viewer";
import { isAdminRole } from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تأیید هویت‌ها — Admin Verifications",
  robots: { index: false, follow: false },
};

export default async function AdminVerificationsPage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!isAdminRole(viewer.role)) {
    return <AdminForbidden page="/admin/verifications" role={viewer.role} />;
  }

  redirect("/admin/approvals?tab=verifications");
}
