/**
 * users/rules.ts — pure user-management permission rules (G3/G4).
 *
 * No DB, no React, no request context. The route handler and vitest share
 * these (single source — same pattern as bulk-edit.ts / ingredient-filter.ts).
 *
 * The admin EDIT password gate for role/isActive changes:
 *   - self-role-change: forbidden outright (accidental lockout protection)
 *   - self-deactivation: forbidden outright (accidental lockout protection)
 *   - role demotion of the LAST ACTIVE admin → guarded (R4a contract)
 *   - deactivation of the LAST ACTIVE admin → guarded (soft-delete)
 *
 * Defense in depth note: in serial API use, one admin alone cannot reach
 * the last-admin refusal branch — the+self guard precedes it. It exists
 * to protect direct/concurrent demotion flows.
 *
 * G1 — the rule matrix is pure permission logic; no data is touched here.
 */

import { type AssignableRole } from "@/lib/repositories/users";

export type UserPatchOp = {
  role?: AssignableRole;
  isActive?: boolean;
};

export type UserEditGuard =
  | { ok: true }
  | { ok: false; code: "self_role_change" | "self_deactivate" | "last_admin" };

export function assertUserEdit(input: {
  /** the acting admin's user id */
  adminId: string;
  /** the row being changed */
  targetId: string;
  /** CURRENT role of the target */
  targetRole: string;
  /** CURRENT active flag of the target */
  targetIsActive: boolean;
  /** count of ACTIVE admins (role=admin, isActive=true) */
  activeAdminCount: number;
  /** the intended role/isActive patch */
  op: UserPatchOp;
}): { ok: true } | { ok: false; code: "self_role_change" | "self_deactivate" | "last_admin" } {
  /* self guards — the session admin cannot alter their own role or
     deactivate themselves (accidental lockout protection) */
  if (input.targetId === input.adminId && input.op.role !== undefined)
    return { ok: false, code: "self_role_change" };
  if (input.targetId === input.adminId && input.op.isActive === false)
    return { ok: false, code: "self_deactivate" };

  /* last-admin guard — only matters when the TARGET is an admin
     (demoting/deactivating an editor never changes the admin count) */
  if (
    input.op.role !== undefined &&
    input.targetRole === "admin" &&
    input.op.role !== "admin" &&
    input.activeAdminCount <= 1
  )
    return { ok: false, code: "last_admin" };
  if (
    input.op.isActive === false &&
    input.targetRole === "admin" &&
    input.targetIsActive &&
    input.activeAdminCount <= 1
  )
    return { ok: false, code: "last_admin" };

  return { ok: true };
}
