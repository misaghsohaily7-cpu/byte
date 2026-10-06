import type { Metadata } from "next";

import { getPanelViewer } from "@/lib/panel-viewer";
import { isAdminRole, listVerificationQueue } from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { VerificationsClient } from "./verifications-client";

/**
 * /admin/verifications (I6) — ADMIN-ONLY queue of creator verification
 * requests (unverified influencers who submitted proof). Editors get 403.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Verifications",
  robots: { index: false, follow: false },
};

export default async function AdminVerificationsPage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!isAdminRole(viewer.role)) {
    return <AdminForbidden page="/admin/verifications" role={viewer.role} />;
  }

  const rows = await listVerificationQueue();

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Verifications</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          {String(rows.length).padStart(2, "0")} creator request{rows.length === 1 ? "" : "s"} awaiting review
        </p>
      </div>
      <VerificationsClient initial={rows} />
    </div>
  );
}
