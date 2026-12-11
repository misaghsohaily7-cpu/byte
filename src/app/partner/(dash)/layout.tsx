import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { getPartnerPageUser } from "@/lib/partner-guard";
import { isAdminRole } from "@/lib/repositories/users";
import { PartnerNav } from "./partner-nav";

/**
 * (dash) route group layout (PHASE 3A-UX) — wraps /partner, /partner/panel,
 * /partner/products, /partner/recipes (+ their new/edit subpages) with the
 * partner chrome. /partner/apply stays OUTSIDE the group.
 */
export default async function PartnerDashLayout({ children }: { children: ReactNode }) {
  const viewer = await getPartnerPageUser();
  const isAdmin = isAdminRole(viewer?.role);
  let slug: string | null = null;
  let status: string | null = null;
  if (viewer) {
    let partner = await db.partner.findUnique({
      where: { userId: viewer.userId },
      select: { slug: true, status: true },
    });
    if (!partner && isAdmin) {
      partner =
        (await db.partner.findFirst({
          where: { slug: "test-partner-kitchen", status: "approved" },
          select: { slug: true, status: true },
        })) ??
        (await db.partner.findFirst({
          where: { status: "approved" },
          orderBy: { createdAt: "asc" },
          select: { slug: true, status: true },
        }));
    }
    slug = partner?.slug ?? null;
    status = partner?.status ?? null;
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] w-full flex-col bg-surface-dim">
      <PartnerNav slug={slug} status={status} isAdmin={isAdmin} />
      <main className="flex-1">{children}</main>
    </div>
  );
}
