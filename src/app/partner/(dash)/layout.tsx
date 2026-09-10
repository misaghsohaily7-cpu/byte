import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { PartnerNav } from "./partner-nav";

/**
 * (dash) route group layout (PHASE 3A-UX) — wraps /partner, /partner/products,
 * /partner/recipes (+ their new/edit subpages) with the partner chrome.
 * /partner/apply stays OUTSIDE the group: applicants get the focused form,
 * not the dashboard nav. The layout only ENRICHES — every page keeps its own
 * requirePartner-equivalent gate, so no auth decisions move here.
 */
export default async function PartnerDashLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  let slug: string | null = null;
  let status: string | null = null;
  if (userId) {
    const partner = await db.partner.findUnique({
      where: { userId },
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
