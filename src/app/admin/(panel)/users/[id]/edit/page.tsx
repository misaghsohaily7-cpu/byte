import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  getUserProfile,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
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
    return (
      <div
        dir="ltr"
        className="flex min-h-[50vh] items-center justify-center p-4 [font-family:var(--font-grotesk),sans-serif]"
      >
        <div className="w-full max-w-sm border-2 border-ink bg-surface p-6 shadow-hard">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-brand" aria-hidden />
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest">
              Access denied — admins only
            </h1>
          </div>
          <p className="mb-4 font-mono text-xs leading-relaxed text-ink-soft">
            Author profiles are a privileged surface. Your account is
            &quot;{live?.role ?? "unknown"}&quot;. The profile API would
            answer 403 anyway.
          </p>
          <Link
            href="/admin/users"
            className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            ← Users
          </Link>
        </div>
      </div>
    );
  }
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  const { id } = await params;
  const profile = await getUserProfile(id);
  if (!profile) redirect("/admin/users");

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
      <UserProfileEditClient profile={profile} />
    </div>
  );
}
