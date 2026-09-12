import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { MembersClient } from "@/components/admin/members-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Members",
  robots: { index: false, follow: false },
};

/**
 * /admin/members (R5b Phase 4) — BYTE CLUB membership administration.
 * ADMIN-ONLY: the (panel) layout admits admin/editor/staff, so this page
 * runs its own role gate — editors get the honest Access-denied card
 * (the page cannot set a 403 status in the App Router; the APIs enforce
 * the REAL 403 via requireAdmin, so an editor can do nothing anywhere).
 */
export default async function AdminMembersPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) {
    return <AdminForbidden page="/admin/members" role={live?.role ?? null} />;
  }
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Members</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          byte club · manual grants · revoke / extend
        </p>
      </div>
      <MembersClient />
    </div>
  );
}
