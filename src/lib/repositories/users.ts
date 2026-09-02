import bcrypt from "bcryptjs";
import { db } from "@/lib/db";

/**
 * Admin repository — USERS (R4a).
 *
 * The ONLY module allowed to touch the User table for the admin surface.
 * API routes and server components import from here — never Prisma in
 * components/pages (owner rule: everything through the repository layer).
 *
 * ROLE CONVENTION (R4a, owner-ordered "admin/editor"):
 *   "admin"  — full panel + user management (created via /admin/setup
 *              first-run bootstrap or by another admin)
 *   "editor" — panel access, content editors (R4b)
 *   "staff"  — LEGACY pre-R4a value (register allow-list still grants it);
 *              treated as editor for panel access. NOT admin.
 *   "user"   — plain reader account
 *
 * AUTH SCOPE NOTE (Task 32 freeze lifted for R4a by owner instruction):
 * this module only ADDS users / changes role fields via admin APIs.
 * auth.ts (providers/callbacks) is untouched — role flows through the
 * existing generic string session field.
 */

export const STAFF_ROLES = ["admin", "editor"] as const;
/** Panel access = admin | editor | legacy staff (≡ editor). */
export const PANEL_ROLES = ["admin", "editor", "staff"] as const;
/** Roles an admin may assign in user management. */
export const ASSIGNABLE_ROLES = ["admin", "editor", "user"] as const;

export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export function isPanelRole(role: string | null | undefined): boolean {
  return !!role && (PANEL_ROLES as readonly string[]).includes(role);
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin";
}

export function isAssignableRole(role: string): role is AssignableRole {
  return (ASSIGNABLE_ROLES as readonly string[]).includes(role);
}

export type AdminUserRow = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: string;
  updatedAt: string;
};

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} as const;

function serialize(row: {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: Date;
  updatedAt: Date;
}): AdminUserRow {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Searchable list for the user-management table (q matches email OR name). */
export async function listUsers(q?: string): Promise<AdminUserRow[]> {
  const term = q?.trim();
  const rows = await db.user.findMany({
    where: term
      ? {
          OR: [
            { email: { contains: term, mode: "insensitive" } },
            { name: { contains: term, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "asc" },
    select: USER_SELECT,
  });
  return rows.map(serialize);
}

/** Live role for session gates (JWT role can go stale — DB is the truth). */
export async function getUserRole(id: string): Promise<string | null> {
  const row = await db.user.findUnique({ where: { id }, select: { role: true } });
  return row?.role ?? null;
}

export async function countAdmins(): Promise<number> {
  return db.user.count({ where: { role: "admin" } });
}

export async function getUserByEmail(
  email: string,
): Promise<{ id: string; email: string; name: string | null; role: string } | null> {
  const row = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true },
  });
  return row;
}

/**
 * Create a user from the admin surface. Password is hashed with the SAME
 * bcryptjs cost-10 as /api/auth/register — login compatibility guaranteed.
 */
export async function createUserAdmin(input: {
  email: string;
  name: string;
  password: string;
  role: AssignableRole;
}): Promise<AdminUserRow> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  const row = await db.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash,
      role: input.role,
    },
    select: USER_SELECT,
  });
  return serialize(row);
}

/** Role change with last-admin guard decided by the CALLER (API layer). */
export async function updateUserRole(
  id: string,
  role: AssignableRole,
): Promise<AdminUserRow | null> {
  try {
    const row = await db.user.update({
      where: { id },
      data: { role },
      select: USER_SELECT,
    });
    return serialize(row);
  } catch {
    // P2025 — record not found
    return null;
  }
}
