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
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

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
    <div className="space-y-4" dir="ltr" data-number-locale="latin">
      <AdminPageHeader
        title="Settings"
        subtitle="account · security"
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <ChangePasswordCard tone="admin" />
          {/* BYTE CLUB gating — the owner's runtime switch (R5b Phase 3) */}
          <GatingToggleCard initialEnabled={await isGatingEnabled()} />
        </div>
        <Surface variant="raised" className="space-y-3 p-4">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Account</h2>
          <dl className="space-y-2 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <dt className="uppercase tracking-wider text-ink-soft">email</dt>
              <dd>{session?.user?.email ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="uppercase tracking-wider text-ink-soft">role</dt>
              <dd><Badge variant="muted" size="xs" className="font-mono uppercase">{live?.role}</Badge></dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="uppercase tracking-wider text-ink-soft">session version</dt>
              <dd>{live?.sessionVersion}</dd>
            </div>
          </dl>
          <p className="border-t-2 border-line pt-2 font-mono text-[10px] leading-relaxed text-ink-soft">
            password change bumps the session version — every existing
            admin//me session must sign in again with the new password.
          </p>
          <Button asChild variant="outline" size="xs" className="font-mono text-[10px] uppercase tracking-wider">
            <Link href="/admin/users">
              user management →
            </Link>
          </Button>
        </Surface>
      </div>
    </div>
  );
}
