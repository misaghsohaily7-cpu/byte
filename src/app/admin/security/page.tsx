import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminSecurityClient } from "./security-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin Security", robots: { index: false, follow: false } };

export default async function AdminSecurityPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!live || !isAdminRole(live.role) || !sessionVersionMatches(session.user.sver, live)) redirect("/admin/login?expired=1");
  const sessionId = session.user.adminSessionId;
  if (!sessionId) redirect("/admin/login?refresh=1");
  const current = await db.adminSession.findFirst({
    where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { mfaVerifiedAt: true },
  });
  if (!current) redirect("/admin/login?refresh=1");
  if (current.mfaVerifiedAt) redirect("/admin");
  return <AdminSecurityClient />;
}
