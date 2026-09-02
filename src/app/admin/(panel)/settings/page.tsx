import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getLiveUser,
  isPanelRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { isGatingEnabled } from "@/lib/settings";
import { ChangePasswordCard } from "@/components/auth/change-password-card";
import { GatingToggleCard } from "@/components/admin/gating-toggle-card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Settings",
  robots: { index: false, follow: false },
};

/**
 * /admin/settings (R5a) — account surface for staff: change password
 * (re-hash + sessionVersion bump) + role display + quick links.
 */
export default async function AdminSettingsPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  const live = await getLiveUser(userId);
  if (!isPanelRole(live?.role)) redirect("/admin/login");
  // stale session-version (password changed elsewhere) → re-sign-in
  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Settings</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          account · security
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <ChangePasswordCard tone="admin" />
          {/* BYTE CLUB gating — the owner's runtime switch (R5b Phase 3) */}
          <GatingToggleCard initialEnabled={await isGatingEnabled()} />
        </div>
        <div className="space-y-3 border-2 border-ink bg-surface p-4 shadow-hard">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Account</h2>
          <dl className="space-y-2 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <dt className="uppercase tracking-wider text-ink-soft">email</dt>
              <dd>{session?.user?.email ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="uppercase tracking-wider text-ink-soft">role</dt>
              <dd className="uppercase">{live?.role}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="uppercase tracking-wider text-ink-soft">session version</dt>
              <dd>{live?.sessionVersion}</dd>
            </div>
          </dl>
          <p className="border-t-2 border-line pt-2 font-mono text-[10px] leading-relaxed text-ink-soft">
            password change bumps the session version — every OTHER admin//me
            session bounces back to login. Public pages don't check (documented).
          </p>
          <Link href="/admin/users" className="inline-block border-2 border-ink bg-cream px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider shadow-hard-sm">
            user management →
          </Link>
        </div>
      </div>
    </div>
  );
}
