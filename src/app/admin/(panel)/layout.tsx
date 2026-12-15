import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { authOptions } from "@/lib/auth";
import { creatorOnlyRedirect } from "@/lib/influencer-access";
import { getAdminMfaStatus } from "@/lib/admin-guard";
import {
  getLiveUser,
  canAccessPanel,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { getDraftCounts } from "@/lib/repositories/admin-stats";
import { AdminChrome } from "./admin-chrome";

/**
 * (panel) route-group layout — THE ADMIN GATE (R4a).
 *
 * Every /admin page except /admin/login and /admin/setup renders inside
 * this gate:
 *   1. no session          → redirect /admin/login
 *   2. role check vs LIVE DB row (JWT role can go stale after admin edits)
 *      → panel roles: admin | editor | legacy staff
 *   3. wrong role          → honest 403 notice (never a silent blank)
 *
 * API routes enforce the same rules independently — the layout is UX,
 * the APIs are the boundary.
 */
export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/admin/login");
  if (session.user.usernameRequired) redirect("/account/complete-username?next=%2Fadmin");

  // R5a: live role + session-version gate (password change elsewhere bounces)
  const live = await getLiveUser(userId);
  const role = live?.role ?? null;
  const creatorEnabled = live?.creatorEnabled ?? role === "influencer";
  if (!canAccessPanel(role, creatorEnabled)) {
    return (
      <div
        dir="ltr"
        data-theme="light"
        className="flex min-h-screen items-center justify-center bg-cream p-4 [font-family:var(--font-grotesk),sans-serif]"
      >
        <div className="w-full max-w-sm surface-raised p-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-brand" aria-hidden />
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest">
              Access denied
            </h1>
          </div>
          <p className="mb-4 font-mono text-xs leading-relaxed text-ink-soft">
            The admin panel needs a staff role (admin/editor) or creator access.
            Your account is a plain reader. Ask an admin to
            elevate your role from /admin/users.
          </p>
          <Link
            href="/"
            className="inline-block border-2 border-border bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
          >
            ← Back to site
          </Link>
        </div>
      </div>
    );
  }

  if (!sessionVersionMatches(session?.user?.sver, live!)) {
    redirect("/admin/login?expired=1");
  }

  // Admin APIs enforce MFA independently. Gate the rendered pages too, so an
  // unenrolled or unverified admin never receives sensitive SSR page data.
  // /admin/security lives outside this route group and remains the enrollment
  // and verification entry point.
  if (role === "admin") {
    const mfaStatus = await getAdminMfaStatus(userId, session.user.adminSessionId);
    if (mfaStatus !== "verified") redirect("/admin/security");
  }

  // Proxy routing uses the JWT for a fast UX redirect. Repeat its allow-list
  // against the LIVE role here, so a stale admin cookie cannot render admin
  // Server Components after the account has been demoted.
  const pathname = (await headers()).get("x-byte-pathname");
  if (pathname) {
    const destination = creatorOnlyRedirect(role, pathname, creatorEnabled);
    if (destination) redirect(destination);
  }

  /* D2 — sidebar draft badges: ONE grouped count query, computed once per
     panel load (the layout IS the per-load cache). */
  const drafts = role === "admin" ? await getDraftCounts().catch(() => undefined) : undefined;

  return (
    /* force-light scope: the admin panel keeps its utilitarian style even
       when the public site runs the dark CRT theme (owner rule, R6 A) */
    <div data-theme="light" data-admin-light>
      <AdminChrome userName={session?.user?.name ?? ""} role={role ?? ""} creatorEnabled={creatorEnabled} drafts={drafts}>
        {children}
      </AdminChrome>
    </div>
  );
}
