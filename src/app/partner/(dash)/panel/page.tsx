import type { Metadata } from "next";
import { requirePartnerPageUser } from "@/lib/partner-guard";
import { renderPartnerPanel } from "../partner-panel-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "پنل همکار — Partner Panel",
  robots: { index: false, follow: false },
};

export default async function PartnerPanelPage() {
  const viewer = await requirePartnerPageUser("/partner/panel");
  return renderPartnerPanel(viewer);
}
