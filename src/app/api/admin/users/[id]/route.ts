import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import {
  countActiveAdmins,
  getUserActiveState,
  isAssignableRole,
  updateUserAdmin,
} from "@/lib/repositories/users";

/**
 * /api/admin/users/[id] — ROLE + ACTIVE MANAGEMENT. ADMIN-ONLY
 * (requireAdmin — live role + session-version gate).
 *
 * PUT/PATCH { role?, creatorEnabled?, isActive? }
 *   Guards:
 *     - self-role-change forbidden (403) — accidental last-admin lockout
 *     - self-deactivation forbidden (403 self_deactivate)
 *     - demoting the last active admin → 409 last_admin (R4a contract)
 *     - deactivating the last active admin → 400 last_admin
 *   - sessionVersion bumps on role change AND deactivation (updateUserAdmin)
 *
 * DELETE — SOFT delete: isActive=false (never a row removal), with the
 * last-admin guard + sessionVersion bump. Same data effect as
 * deactivation; exists as a verb for the UI's Delete action.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found |
 *   self_role_change | self_deactivate | last_admin | server_error
 */

const putSchema = z
  .object({
    role: z.string().optional(),
    creatorEnabled: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => d.role !== undefined || d.creatorEnabled !== undefined || d.isActive !== undefined, {
    message: "role, creatorEnabled or isActive required",
  });

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = putSchema.safeParse(body);
  if (
    !parsed.success ||
    (parsed.data.role !== undefined && !isAssignableRole(parsed.data.role))
  ) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const { role, creatorEnabled, isActive } = parsed.data;

  let { id } = await params;
  id = id.trim();

  const target = await getUserActiveState(id);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Admin is reserved for the owner: an existing admin may be demoted,
  // but no account can be promoted to admin through user management.
  if (role === "admin" && target.role !== "admin") {
    return NextResponse.json({ error: "admin_role_reserved" }, { status: 403 });
  }

  // Strict Partner != Editor isolation: a B2B Partner account cannot also
  // hold staff/editor/creator panel capabilities so panels never mix.
  if (
    target.hasPartner &&
    (role === "editor" || role === "admin" || creatorEnabled === true)
  ) {
    return NextResponse.json({ error: "partner_role_conflict" }, { status: 409 });
  }

  // self guards — the session admin cannot alter their own role or
  // deactivate themselves (accidental lockout protection)
  if (id === guard.userId && role !== undefined) {
    return NextResponse.json({ error: "self_role_change" }, { status: 403 });
  }
  if (id === guard.userId && isActive === false) {
    return NextResponse.json({ error: "self_deactivate" }, { status: 403 });
  }

  // last-admin guards — counts ACTIVE admins, and only matters when the
  // TARGET is an admin (demoting/deactivating an editor never changes the
  // admin count):
  //   - role demotion of the last active admin → 409 (R4a contract)
  //   - deactivation of the last active admin → 400
  if (
    role !== undefined &&
    target.role === "admin" &&
    role !== "admin" &&
    (await countActiveAdmins()) <= 1
  ) {
    return NextResponse.json({ error: "last_admin" }, { status: 409 });
  }
  if (
    isActive === false &&
    target.role === "admin" &&
    target.isActive &&
    (await countActiveAdmins()) <= 1
  ) {
    return NextResponse.json({ error: "last_admin" }, { status: 400 });
  }

  const user = await updateUserAdmin(id, { role: role as Parameters<typeof updateUserAdmin>[1]["role"], creatorEnabled, isActive }, guard.userId);
  if (!user.ok) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ user: user.user });
}

/** PATCH — legacy alias of PUT (the R4a editor UI still speaks PATCH). */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return PUT(request, { params });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let { id } = await params;
  id = id.trim();

  if (id === guard.userId) {
    return NextResponse.json({ error: "self_deactivate" }, { status: 403 });
  }
  const target = await getUserActiveState(id);
  if (!target) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (target.role === "admin" && target.isActive && (await countActiveAdmins()) <= 1) {
    return NextResponse.json({ error: "last_admin" }, { status: 400 });
  }

  const user = await updateUserAdmin(id, { isActive: false }, guard.userId);
  if (!user.ok) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ user: user.user });
}
