import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, isAdminRole, sessionVersionMatches } from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { ClubPolicyClient } from "@/components/admin/club-policy-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin — BYTE CLUB", robots: { index: false, follow: false } };

export default async function AdminClubPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isAdminRole(live?.role)) return <AdminForbidden page="/admin/club" role={live?.role ?? null} />;
  if (!sessionVersionMatches(session?.user?.sver, live!)) redirect("/admin/login?expired=1");

  return (
    <div className="space-y-4" dir="ltr">
      <header>
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">Membership control · owner only</p>
        <h1 className="mt-1 font-display text-2xl font-bold">BYTE CLUB</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-soft">
          Control tool access, feature availability, plan messaging and sales. Changes stay in draft until you publish them.
        </p>
      </header>
      <ClubPolicyClient />
    </div>
  );
}
