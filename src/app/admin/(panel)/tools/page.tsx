import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAdminClubPolicyBundle } from "@/lib/club-policy";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { getSiteConfig } from "@/lib/site-config";
import { AdminToolsClient } from "@/components/admin/admin-tools-client";
import { AdminForbidden } from "@/components/retro/admin-forbidden";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "مدیریت ابزارها — Admin Tools",
  robots: { index: false, follow: false },
};

export default async function AdminToolsPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) return <AdminForbidden page="/admin/tools" role={live?.role ?? null} />;
  if (!sessionVersionMatches(session?.user?.sver, live!)) redirect("/admin/login?expired=1");

  const [bundle, siteConfig] = await Promise.all([
    getAdminClubPolicyBundle(),
    getSiteConfig(),
  ]);

  const activeOrDraft = bundle.draft ?? bundle.current;

  return (
    <AdminToolsClient
      initialConfig={{
        salesOpen: activeOrDraft.salesOpen,
        savedFormulaLimit: activeOrDraft.savedFormulaLimit,
        savedToolPresetLimit: activeOrDraft.savedToolPresetLimit,
        notebookEntryLimit: activeOrDraft.notebookEntryLimit,
        notebookPhotoLimitPerEntry: activeOrDraft.notebookPhotoLimitPerEntry,
        notebookStorageBytes: activeOrDraft.notebookStorageBytes,
        notebookPhotoMaxBytes: activeOrDraft.notebookPhotoMaxBytes,
        notebookPhotoMaxDimension: activeOrDraft.notebookPhotoMaxDimension,
        tools: activeOrDraft.tools,
        features: activeOrDraft.features,
      }}
      initialRevision={bundle.current.revision}
      initialHasDraft={Boolean(bundle.draft)}
      initialSiteConfig={siteConfig}
    />
  );
}
