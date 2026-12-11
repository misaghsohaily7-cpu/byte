import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLiveUser, isAdminRole, isPanelRole } from "@/lib/repositories/users";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "هدایت حساب — Account redirect",
  robots: { index: false, follow: false },
};

/**
 * Resolves the signed-in user's dedicated home panel based on live DB state:
 *   admin                                        -> /admin
 *   editor / staff / creatorEnabled / influencer -> /creator/panel
 *   partner row exists                           -> /partner/panel
 *   plain user                                   -> /me
 */
export default async function RoleRedirectPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const live = await getLiveUser(userId);
  if (!live || !live.isActive) redirect("/login");

  if (isAdminRole(live.role)) redirect("/admin");
  if (isPanelRole(live.role) || live.creatorEnabled || live.role === "influencer") {
    redirect("/creator/panel");
  }

  const partner = await db.partner.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (partner) redirect("/partner/panel");

  redirect("/me");
}
