import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLiveUser, isPanelRole } from "@/lib/repositories/users";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "هدایت همکار — Partner redirect",
  robots: { index: false, follow: false },
};

/**
 * /auth/partner-redirect (PHASE 3A-UX) — post-login funnel for
 * /login?mode=partner. Server-side role/partner resolution:
 *   panel staff (admin/editor/staff) → /admin  (existing behavior)
 *   Partner row exists (any status)  → /partner (dashboard or status view)
 *   no Partner row                   → /partner/apply
 * Anonymous visitors loop back through login with this page as ?next.
 */
export default async function PartnerRedirectPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/login?mode=partner&next=%2Fauth%2Fpartner-redirect");

  const live = await getLiveUser(userId);
  if (!live || !live.isActive) {
    redirect("/login?mode=partner&next=%2Fauth%2Fpartner-redirect");
  }
  if (isPanelRole(live.role)) redirect("/admin");

  const partner = await db.partner.findUnique({
    where: { userId },
    select: { id: true },
  });
  redirect(partner ? "/partner" : "/partner/apply");
}
