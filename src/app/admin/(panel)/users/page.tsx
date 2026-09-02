import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getUserRole,
  isAdminRole,
  listUsers,
} from "@/lib/repositories/users";
import { UsersClient } from "./users-client";

/**
 * /admin/users — USER MANAGEMENT (R4a). ADMIN-ONLY.
 *
 * Server gate: the (panel) layout already guarantees a staff session; this
 * page additionally requires role=admin (editors get an honest notice).
 * APIs re-check independently — the page gate is UX, the API is the wall.
 *
 * Queries: 1 (role) + 1 (list) = 2 — inside the ≤3/render budget.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Users",
  robots: { index: false, follow: false },
};

export default async function AdminUsersPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  const role = userId ? await getUserRole(userId) : null;

  if (!isAdminRole(role)) {
    return (
      <div dir="ltr" className="border-2 border-ink bg-surface p-6 shadow-hard">
        <h1 className="font-mono text-sm font-bold uppercase tracking-widest">
          Admin role required
        </h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-ink-soft">
          User management is admin-only (your role: {role ?? "unknown"}).
          User APIs refuse this request independently — nothing was exposed.
        </p>
      </div>
    );
  }

  const users = await listUsers();
  return <UsersClient initialUsers={users} />;
}
