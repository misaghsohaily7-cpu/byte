import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getUserRole,
  isAdminRole,
  listUsers,
} from "@/lib/repositories/users";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { UsersClient } from "./users-client";

/**
 * /admin/users — USER MANAGEMENT (R4a). ADMIN-ONLY.
 *
 * Server gate: the (panel) layout already guarantees a staff session; this
 * page additionally requires role=admin — P2 renders the shared retro 403
 * card for everyone else. APIs re-check independently — the page gate is
 * UX, the API is the wall.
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
    return <AdminForbidden page="/admin/users" role={role} />;
  }

  const users = await listUsers();
  return <UsersClient initialUsers={users} />;
}
