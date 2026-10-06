import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  getUserProfile,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { listVerticals } from "@/lib/repositories/taxonomy";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { UserProfileEditClient } from "./edit-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Author profile",
  robots: { index: false, follow: false },
};

/**
 * /admin/users/[id]/edit (C1) — public author-profile editor.
 * ADMIN-ONLY (mirrors the /admin/members gate): the (panel) layout admits
 * any panel role, so this page runs its own admin gate; the PUT API
 * (requireAdmin) enforces the REAL 403.
 */
export default async function UserProfileEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) {
    return <AdminForbidden page="/admin/users/[id]/edit" role={live?.role ?? null} />;
  }
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  const { id } = await params;
  const profile = await getUserProfile(id);
  if (!profile) redirect("/admin/users");

  const verticals = await listVerticals();

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">
          Author profile
        </h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          {profile.email} · role: {profile.role} · public identity for
          attribution
        </p>
      </div>
      <UserProfileEditClient profile={profile} verticals={verticals} />
    </div>
  );
}
