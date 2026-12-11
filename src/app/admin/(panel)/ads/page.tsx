import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPanelViewer } from "@/lib/panel-viewer";
import { isAdminRole } from "@/lib/repositories/users";
import { listAdminAdCampaigns } from "@/lib/repositories/ads";
import { listAdminSponsors } from "@/lib/repositories/sponsors";
import { AdsClient } from "./ads-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Ads & Sponsors",
  robots: { index: false, follow: false },
};

export default async function AdminAdsPage() {
  const viewer = await getPanelViewer();
  if (!viewer || !isAdminRole(viewer.role)) redirect("/admin");
  const [campaigns, sponsors] = await Promise.all([
    listAdminAdCampaigns(),
    listAdminSponsors(),
  ]);
  return <AdsClient initialCampaigns={campaigns} initialSponsors={sponsors} />;
}
