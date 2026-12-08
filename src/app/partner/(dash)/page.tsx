import type { Metadata } from "next";
import { requirePartnerPageUser } from "@/lib/partner-guard";
import { renderPartnerPanel } from "./partner-panel-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "داشبورد همکار — Partner dashboard",
  robots: { index: false, follow: false },
};

/**
 * /partner (PHASE 3A-UX) — the partner hub inside the (dash) chrome.
 *   anonymous            → login
 *   no Partner row       → admin preview (when admin) or /partner/apply
 *   pending/rejected/suspended → honest status view
 *   approved             → dashboard
 */
export default async function PartnerHomePage() {
  const viewer = await requirePartnerPageUser("/partner");
  return renderPartnerPanel(viewer);
}
