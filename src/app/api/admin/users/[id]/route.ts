import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  countAdmins,
  getUserRole,
  isAdminRole,
  isAssignableRole,
  updateUserRole,
} from "@/lib/repositories/users";

/**
 * PATCH /api/admin/users/[id] — ROLE CHANGE (R4a). ADMIN-ONLY.
 *
 * Body: { role: "admin" | "editor" | "user" }
 *
 * Guards:
 *   - live admin role check (same as the collection route)
 *   - self-demotion forbidden (an admin cannot change their own role —
 *     locks out the last admin by accident)
 *   - last-admin guard: demoting the ONLY admin is refused (409)
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found | last_admin
 */

const patchSchema = z.object({ role: z.string() });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions).catch(() => null);
  const adminId = session?.user?.id;
  if (!adminId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdminRole(await getUserRole(adminId))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success || !isAssignableRole(parsed.data.role)) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const { id } = await params;

  // self-demotion guard — the session admin cannot alter their own role
  if (id === adminId) {
    return NextResponse.json({ error: "self_role_change" }, { status: 409 });
  }

  // last-admin guard — demoting the only admin would lock user management
  if (parsed.data.role !== "admin" && (await countAdmins()) <= 1) {
    return NextResponse.json({ error: "last_admin" }, { status: 409 });
  }

  const user = await updateUserRole(id, parsed.data.role);
  if (!user) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ user });
}
