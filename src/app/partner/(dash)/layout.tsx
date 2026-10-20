import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { getPartnerPageUser } from "@/lib/partner-guard";
import { PartnerNav } from "./partner-nav";

/**
 * (dash) route group layout (PHASE 3A-UX) — wraps /partner, /partner/products,
 * /partner/recipes (+ their new/edit subpages) with the partner chrome.
 * /partner/apply stays OUTSIDE the group: applicants get the focused form,
 * not the dashboard nav. The layout only ENRICHES — every page keeps its own
 * requirePartner-equivalent gate, so no auth decisions move here.
 */
export default async function PartnerDashLayout({ children }: { children: ReactNode }) {
  const viewer = await getPartnerPageUser();
  let slug: string | null = null;
  let status: string | null = null;
  if (viewer) {
    const partner = await db.partner.findUnique({
      where: { userId: viewer.userId },
      select: { slug: true, status: true },
    });
    slug = partner?.slug ?? null;
    status = partner?.status ?? null;
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] w-full flex-col bg-surface-dim" dir="ltr">
      <PartnerNav slug={slug} status={status} />
      <main className="flex-1">{children}</main>
    </div>
  );
}
