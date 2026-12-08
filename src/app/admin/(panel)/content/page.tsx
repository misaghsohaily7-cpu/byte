import type { Metadata } from "next";
import { listContentOverview } from "@/lib/repositories/content";
import { AdminBilingualHeader } from "@/components/admin/admin-ui";
import { ContentClient } from "./content-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "مرکز محتوا — Admin Content",
  robots: { index: false, follow: false },
};

export default async function AdminContentPage() {
  const overview = await listContentOverview();
  return (
    <div className="space-y-4">
      <AdminBilingualHeader
        kicker="BYTE · CONTENT HUB"
        titleFa="مرکز انتشار محتوا"
        titleEn="Content"
        subtitleFa="وضعیت انتشار · تغییر سریع · به‌روزرسانی خودکار کش"
        subtitleEn="publish state · one-click toggle · auto-revalidated"
      />
      <ContentClient initial={overview} />
    </div>
  );
}
