import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  isAdminRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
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
            Membership administration needs the admin role. Your account is
            &quot;{live?.role ?? "unknown"}&quot;. The members API would answer
            403 anyway.
          </p>
          <Link
            href="/admin"
            className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            ← Dashboard
          </Link>
        </div>
      </div>
    );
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
