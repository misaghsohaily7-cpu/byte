import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getLiveUser,
  isPanelRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { AdminLoginForm } from "./admin-login-form";

/**
 * /admin/login — staff-only gate page (R4a). Public login at /login stays
 * untouched; this is the admin surface's own utilitarian entry.
 * Already-signed-in staff are bounced straight to /admin.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; refresh?: string }>;
}) {
  const { expired, refresh } = await searchParams;
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (userId) {
    const live = await getLiveUser(userId);
    if (live && isPanelRole(live.role) && sessionVersionMatches(session?.user?.sver, live)) {
      if (live.role !== "admin") redirect("/admin");
      const adminSessionId = session.user.adminSessionId;
      const adminSession = adminSessionId
        ? await db.adminSession.findFirst({
            where: { id: adminSessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
            select: { id: true },
          })
        : null;
      if (adminSession) redirect("/admin/security");
      // Legacy/stale JWTs may still identify the admin but lack a usable
      // revocable admin session. Let them reauthenticate instead of bouncing
      // between /admin/login and /admin/security.
    }
  }
  return (
    <div data-theme="light">
      <AdminLoginForm notice={
        refresh === "1"
          ? "نشست مدیر نیاز به نوسازی دارد — دوباره وارد شو تا پنل امن باز شود."
          : expired === "1"
            ? "نشست شما منقضی شد — برای امنیت دوباره وارد شوید."
            : undefined
      } />
    </div>
  );
}
