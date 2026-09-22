import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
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
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

function serialize(row: {
  id: string;
  email: string;
  name: string | null;
  role: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AdminUserRow {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    isActive: row.isActive,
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

/**
 * Role + raw active state (independent of getLiveUser, which hides
 * inactive users) — powers the admin-update last-admin guard, where the
 * TARGET's deactivation state (not the admin's) matters.
 */
export async function getUserActiveState(
  id: string,
): Promise<{ role: string; isActive: boolean } | null> {
  const row = await db.user.findUnique({
    where: { id },
    select: { role: true, isActive: true },
  });
  return row ?? null;
}

export type LiveUser = {
  id: string;
  role: string;
  sessionVersion: number;
  isActive: boolean;
};

/**
 * Live row for session gates that ALSO enforce the session version.
 * INACTIVE users read as NULL: every gate built on this live row (admin
 * guards, /me, membership viewer) treats a soft-disabled account as if it
 * did not exist — that is what gives the isActive switch its teeth.
 */
export async function getLiveUser(id: string): Promise<LiveUser | null> {
  const row = await db.user.findUnique({
    where: { id },
    select: { id: true, role: true, sessionVersion: true, isActive: true },
  });
  if (!row || !row.isActive) return null;
  return row;
}

/**
 * Active admins (role admin AND isActive) — the LAST-ADMIN guard counts
 * THESE, not mere admin roles: deactivating the second admin leaves one
 * working admin, deactivating the last one locks the panel.
 */
export async function countActiveAdmins(): Promise<number> {
  return db.user.count({ where: { role: "admin", isActive: true } });
}

/**
 * Admin-surface updates (role / isActive) with session invalidation:
 * - role change     → sessionVersion bump (role snapshot in JWT is stale)
 * - deactivating    → sessionVersion bump (sensitive surfaces bounce)
 * - re-activating   → no bump (harmless; no live sessions to preserve)
 * Last-admin guards are enforced by the CALLER (route), matching the
 * R4a "guard at the API layer" convention (cf. updateUserRole).
 */
export async function updateUserAdmin(
  id: string,
  data: { role?: AssignableRole; isActive?: boolean },
): Promise<{ ok: true; user: AdminUserRow } | { ok: false; code: "not_found" }> {
  const current = await db.user.findUnique({ where: { id }, select: { role: true, isActive: true } });
  if (!current) return { ok: false, code: "not_found" };
  const roleChanged = data.role !== undefined && data.role !== current.role;
  const deactivate = data.isActive === false && current.isActive;
  const patch: Record<string, unknown> = { ...data };
  if (roleChanged || deactivate) {
    patch.sessionVersion = { increment: 1 };
  }
  try {
    const row = await db.user.update({ where: { id }, data: patch, select: USER_SELECT });
    return { ok: true, user: serialize(row) };
  } catch {
    // P2025 — record vanished between the reads
    return { ok: false, code: "not_found" };
  }
}

/**
 * Admin-initiated password reset: hash cost-10 (same method as every
 * auth flow), bump sessionVersion (all of the user's sessions die), and
 * clear any outstanding reset token.
 */
export async function setUserPassword(
  id: string,
  password: string,
): Promise<{ ok: true; user: AdminUserRow } | { ok: false; code: "not_found" }> {
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const row = await db.user.update({
      where: { id },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
        passwordResetJti: null,
        passwordResetExpires: null,
      },
      select: USER_SELECT,
    });
    return { ok: true, user: serialize(row) };
  } catch {
    return { ok: false, code: "not_found" };
  }
}

/**
 * Session-version gate (R5a): true when the JWT `sver` matches the live row.
 * Enforced on the SENSITIVE surfaces only (admin + /me + their APIs) —
 * public ISR pages intentionally skip the check (documented in worklog).
 */
export function sessionVersionMatches(
  tokenSver: number | undefined,
  live: LiveUser,
): boolean {
  return (tokenSver ?? 0) === live.sessionVersion;
}

/* ------------------------------------------------------------------ */
/* PASSWORD RESET + CHANGE (R5a)                                       */
/* ------------------------------------------------------------------ */

const RESET_TTL_MIN = 30;

/**
 * NEXTAUTH_SECRET — fail-closed in production, dev-only fallback elsewhere.
 * Rail-1 (security audit): password-reset JWTs are signed with this secret;
 * a production deploy without it must NEVER silently fall back to a public
 * constant — the reset link would be forgeable by anyone who reads the code.
 * G1/G3: one factory, both flows (forgot + reset) use it.
 */
export function nextAuthSecret(): Uint8Array {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET is required in production");
  }
  return new TextEncoder().encode(secret ?? "byte-dev-secret");
}

export function hashJti(jti: string): string {
  return createHash("sha256").update(jti).digest("hex");
}

export type ForgotResult =
  | { ok: true; emailed: false; devLink?: string }
  | { ok: false; reason: "rate_limited" };

/**
 * Forgot-password: rate-limited upstream (3/h/email). Generates a 30min
 * single-use signed JWT whose jti is stored (hashed) on the user — only
 * ONE active reset token per user; a newer request invalidates the older.
 * NO email service yet: the link is returned for the SERVER LOG only —
 * the API never claims an email was sent (honest UX, owner-ordered).
 * Passwordless accounts (Google-only) get no link (logged instead).
 */
export async function requestPasswordReset(email: string): Promise<ForgotResult> {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });
  if (!user || !user.passwordHash) {
    return { ok: true, emailed: false };
  }
  const jti = randomUUID();
  const token = await new SignJWT({ purpose: "password-reset", jti })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${RESET_TTL_MIN}m`)
    .sign(nextAuthSecret());

  await db.user.update({
    where: { id: user.id },
    data: {
      passwordResetJti: hashJti(jti),
      passwordResetExpires: new Date(Date.now() + RESET_TTL_MIN * 60_000),
    },
  });

  return {
    ok: true,
    emailed: false,
    devLink: `/reset-password?token=${token}`,
  };
}

export type ResetResult =
  | { ok: true }
  | { ok: false; reason: "invalid_or_expired" };

/** Single-use: the stored jti is cleared on success + sessionVersion bumps. */
export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<ResetResult> {
  let sub: string;
  let jti: string;
  try {
    const verified = await jwtVerify(token, nextAuthSecret());
    if (verified.payload.purpose !== "password-reset" || !verified.payload.sub) {
      return { ok: false, reason: "invalid_or_expired" };
    }
    sub = verified.payload.sub;
    jti = String(verified.payload.jti ?? "");
  } catch {
    return { ok: false, reason: "invalid_or_expired" };
  }
  if (!jti) return { ok: false, reason: "invalid_or_expired" };

  const user = await db.user.findUnique({
    where: { id: sub },
    select: {
      id: true,
      passwordResetJti: true,
      passwordResetExpires: true,
    },
  });
  if (
    !user ||
    !user.passwordResetJti ||
    user.passwordResetJti !== hashJti(jti) ||
    !user.passwordResetExpires ||
    user.passwordResetExpires.getTime() < Date.now()
  ) {
    return { ok: false, reason: "invalid_or_expired" };
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      passwordResetJti: null,
      passwordResetExpires: null,
      sessionVersion: { increment: 1 }, // stale admin//me sessions bounce
    },
  });
  return { ok: true };
}

export type ChangeResult =
  | { ok: true }
  | { ok: false; reason: "wrong_current" }
  | { ok: false; reason: "not_found" };

/** Change own password: current verified, new hashed, other sessions die. */
export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<ChangeResult> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });
  if (!user || !user.passwordHash) return { ok: false, reason: "not_found" };
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) return { ok: false, reason: "wrong_current" };
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      sessionVersion: { increment: 1 },
      passwordResetJti: null,
      passwordResetExpires: null,
    },
  });
  return { ok: true };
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

/* ------------------------------------------------------------------ */
/* C1 AUTHOR ATTRIBUTION — public profiles + author picker             */
/* ------------------------------------------------------------------ */

export type AuthorOption = {
  id: string;
  name: string | null;
  email: string;
  slug: string;
  title: string | null;
};

/**
 * Author-select feed for the B2/B3 editors: panel-role users who HAVE a
 * public profile slug. Content without a slug is never publicly
 * attributable, so it is not offered here.
 */
export async function listAuthors(): Promise<AuthorOption[]> {
  const rows = await db.user.findMany({
    where: {
      role: { in: [...PANEL_ROLES] },
      slug: { not: null },
    },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, email: true, slug: true, title: true },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    slug: r.slug as string,
    title: r.title,
  }));
}

export type UserProfileRow = {
  id: string;
  email: string;
  role: string;
  name: string | null;
  bioFa: string | null;
  bioEn: string | null;
  avatar: string | null;
  title: string | null;
  slug: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Full profile for the /admin/users/[id]/edit surface (admin-only caller). */
export async function getUserProfile(id: string): Promise<UserProfileRow | null> {
  const row = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      role: true,
      name: true,
      bioFa: true,
      bioEn: true,
      avatar: true,
      title: true,
      slug: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!row) return null;
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function isUserSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const row = await db.user.findUnique({ where: { slug }, select: { id: true } });
  return !!row && row.id !== excludeId;
}

export type UserProfileUpdate = {
  name?: string | null;
  bioFa?: string | null;
  bioEn?: string | null;
  avatar?: string | null;
  title?: string | null;
  slug?: string | null;
};

/**
 * Update the PUBLIC profile fields only — never email/role/password/
 * sessionVersion (those have their own guarded flows). Null clears a
 * field; slug null = "not an author" (badges/profile disappear).
 * Slug uniqueness is pre-checked by the CALLER (route layer).
 */
export async function updateUserProfile(
  id: string,
  data: UserProfileUpdate,
): Promise<UserProfileRow | null> {
  try {
    const row = await db.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        role: true,
        name: true,
        bioFa: true,
        bioEn: true,
        avatar: true,
        title: true,
        slug: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return {
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch {
    // P2025 — record not found
    return null;
  }
}
