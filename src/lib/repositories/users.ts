import { cache } from "react";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { db } from "@/lib/db";
import {
  influencerProfileSchema,
  type InfluencerProfileInput,
} from "@/lib/schemas/influencer";
import { checkInstagramHandle } from "@/lib/instagram/check-handle";
import { accountCodeFor, membershipCodeFor } from "@/lib/account-identity";
import { authEmailLink, emailTransport, sendTransactionalEmail } from "@/lib/email/provider";

/**
 * Admin repository — USERS (R4a).
 *
 * The ONLY module allowed to touch the User table for the admin surface.
 * API routes and server components import from here — never Prisma in
 * components/pages (owner rule: everything through the repository layer).
 *
 * ROLE CONVENTION (R4a, owner-ordered "admin/editor"):
 *   "admin"  — full panel + user management (first-run bootstrap; reserved
 *              for the site owner and not assignable to new accounts)
 *   "editor" — panel access, content editors (R4b)
 *   "staff"  — LEGACY pre-R4a value; public registration no longer grants it
 *              and user management cannot newly assign it. Treated as editor
 *              for panel access. NOT admin.
 *   "user"   — plain reader account
 *
 * Creator participation is the independent `creatorEnabled` capability and
 * may coexist with admin/editor/user access.
 *
 * AUTH SCOPE NOTE (Task 32 freeze lifted for R4a by owner instruction):
 * this module only ADDS users / changes role fields via admin APIs.
 * auth.ts (providers/callbacks) is untouched — role flows through the
 * existing generic string session field.
 */

/** Panel access = admin | editor | legacy staff (≡ editor). */
export const PANEL_ROLES = ["admin", "editor", "staff"] as const;
/** Existing roles that may be preserved or removed in user management. */
export const ASSIGNABLE_ROLES = ["admin", "editor", "user"] as const;
/** New accounts cannot be given the owner's exclusive admin role. */
export const CREATABLE_ROLES = ["editor", "user"] as const;

export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export function isPanelRole(role: string | null | undefined): boolean {
  return !!role && (PANEL_ROLES as readonly string[]).includes(role);
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "admin";
}

/**
 * Who may enter the panel. Creator-only users get the creator deck;
 * creator-enabled editors/admins retain their normal staff access too.
 */
export function canAccessPanel(role: string | null | undefined, creatorEnabled = false): boolean {
  return isPanelRole(role) || creatorEnabled || role === "influencer";
}

export function isAssignableRole(role: string): role is AssignableRole {
  return (ASSIGNABLE_ROLES as readonly string[]).includes(role);
}

export type AdminUserRow = {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  role: string;
  creatorEnabled: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  /* I1 — influencer surface (null for non-creators) */
  instagramHandle: string | null;
  isVerified: boolean;
  /* I6 — verified-at timestamp + last automated handle check */
  verifiedAt: string | null;
  handleCheckResult: string | null;
  /* I7 — successful referrals this user has brought in */
  referralCount: number;
  /* I8 — activity tier */
  activityTier: string;
  /* PHASE 3A — partner is an organization relationship, not a User.role. */
  partner: { id: string; businessName: string; status: string } | null;
  accountCode: string;
  membership: { tier: "free" | "club" | "pro"; code: string | null; expiresAt: string | null };
};

const USER_SELECT = {
  id: true,
  email: true,
  username: true,
  name: true,
  role: true,
  accountCode: true,
  creatorEnabled: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  instagramHandle: true,
  isVerified: true,
  verifiedAt: true,
  handleCheckResult: true,
  activityTier: true,
  partner: { select: { id: true, businessName: true, status: true } },
} as const;

function serialize(row: {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  role: string;
  creatorEnabled: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  instagramHandle: string | null;
  isVerified: boolean;
  verifiedAt: Date | null;
  handleCheckResult: string | null;
  activityTier: string;
  partner: { id: string; businessName: string; status: string } | null;
  accountCode?: string | null;
}): AdminUserRow {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    name: row.name,
    role: row.role,
    creatorEnabled: row.creatorEnabled,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    instagramHandle: row.instagramHandle,
    isVerified: row.isVerified,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    handleCheckResult: row.handleCheckResult,
    referralCount: 0,
    activityTier: row.activityTier,
    partner: row.partner,
    accountCode: row.accountCode ?? accountCodeFor({
      userId: row.id,
      role: row.role,
      partnerId: row.partner?.id ?? null,
    }),
    membership: { tier: "free", code: null, expiresAt: null },
  };
}

/** Searchable list for the user-management table (q matches email, username or name). */
export async function listUsers(q?: string): Promise<AdminUserRow[]> {
  const term = q?.trim();
  const [rows, grouped] = await Promise.all([
    db.user.findMany({
      where: term
        ? {
            OR: [
              { email: { contains: term, mode: "insensitive" } },
              { username: { contains: term, mode: "insensitive" } },
              { name: { contains: term, mode: "insensitive" } },
              { accountCode: { contains: term, mode: "insensitive" } },
              { partner: { is: { businessName: { contains: term, mode: "insensitive" } } } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "asc" },
      select: USER_SELECT,
    }),
    /* I7 — successful-referral counts in ONE grouped query (no N+1). */
    db.user.groupBy({
      by: ["referredBy"],
      where: { referredBy: { not: null }, firstRecipeApprovedAt: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const activeSubs = await db.subscription.findMany({
    where: {
      status: "active",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: [{ expiresAt: "desc" }],
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      plan: { select: { accessLevel: true } },
      membershipCode: true,
    },
  });
  const countById = new Map(grouped.map((g) => [g.referredBy as string, g._count._all]));
  const membershipByUserId = new Map<string, AdminUserRow["membership"]>();
  for (const sub of activeSubs) {
    const tier: "club" | "pro" = sub.plan.accessLevel === "pro" ? "pro" : "club";
    const existing = membershipByUserId.get(sub.userId);
    if (!existing || (existing.tier !== "pro" && tier === "pro")) {
      membershipByUserId.set(sub.userId, {
        tier,
        code: sub.membershipCode ?? membershipCodeFor({ subscriptionId: sub.id, accessLevel: tier }),
        expiresAt: sub.expiresAt ? sub.expiresAt.toISOString() : null,
      });
    }
  }
  return rows.map((r) => ({
    ...serialize(r),
    referralCount: countById.get(r.id) ?? 0,
    membership: membershipByUserId.get(r.id) ?? { tier: "free", code: null, expiresAt: null },
  }));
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
): Promise<{ role: string; isActive: boolean; hasPartner: boolean } | null> {
  const row = await db.user.findUnique({
    where: { id },
    select: { role: true, isActive: true, partner: { select: { id: true } } },
  });
  return row ? { role: row.role, isActive: row.isActive, hasPartner: Boolean(row.partner) } : null;
}

export type LiveUser = {
  id: string;
  role: string;
  creatorEnabled: boolean;
  sessionVersion: number;
  isActive: boolean;
};

/**
 * Live row for session gates that ALSO enforce the session version.
 * INACTIVE users read as NULL: every gate built on this live row (admin
 * guards, /me, membership viewer) treats a soft-disabled account as if it
 * did not exist — that is what gives the isActive switch its teeth.
 */
export const getLiveUser = cache(async (id: string): Promise<LiveUser | null> => {
  const row = await db.user.findUnique({
    where: { id },
    select: { id: true, role: true, creatorEnabled: true, sessionVersion: true, isActive: true },
  });
  if (!row || !row.isActive) return null;
  return row;
});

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
  data: { role?: AssignableRole; creatorEnabled?: boolean; isActive?: boolean },
  actorId?: string,
): Promise<{ ok: true; user: AdminUserRow } | { ok: false; code: "not_found" }> {
  try {
    return await db.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id }, select: { role: true, creatorEnabled: true, isActive: true, partner: { select: { id: true } } } });
      if (!current) return { ok: false as const, code: "not_found" as const };
      const roleChanged = data.role !== undefined && data.role !== current.role;
      const creatorChanged = data.creatorEnabled !== undefined && data.creatorEnabled !== current.creatorEnabled;
      const activeChanged = data.isActive !== undefined && data.isActive !== current.isActive;
      const deactivate = data.isActive === false && current.isActive;
      const shouldInvalidateSessions = roleChanged || creatorChanged || deactivate;
      const patch: Record<string, unknown> = { ...data };
      if (roleChanged && data.role && !current.partner) patch.accountCode = accountCodeFor({ userId: id, role: data.role });
      if (shouldInvalidateSessions) patch.sessionVersion = { increment: 1 };
      const row = await tx.user.update({ where: { id }, data: patch, select: USER_SELECT });
      if (shouldInvalidateSessions) {
        await tx.mobileRefreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      if (actorId && (roleChanged || creatorChanged || activeChanged)) {
        await tx.adminAuditEvent.create({ data: {
          actorId,
          action: "user_admin_access_updated",
          entityType: "user",
          entityId: id,
          beforeJson: { role: current.role, creatorEnabled: current.creatorEnabled, isActive: current.isActive },
          afterJson: { role: row.role, creatorEnabled: row.creatorEnabled, isActive: row.isActive },
        } });
      }
      return { ok: true as const, user: serialize(row) };
    });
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
    const row = await db.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          passwordHash,
          sessionVersion: { increment: 1 },
          passwordResetJti: null,
          passwordResetExpires: null,
        },
        select: USER_SELECT,
      });
      await tx.mobileRefreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return updated;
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
  | { ok: true; emailed: boolean; devLink?: string }
  | { ok: false; reason: "rate_limited" };

/**
 * Forgot-password: rate-limited upstream (3/h/email). Generates a 30min
 * single-use signed JWT whose jti is stored (hashed) on the user — only
 * ONE active reset token per user; a newer request invalidates the older.
 * A configured provider delivers the link. Non-production uses a private
 * in-memory mail sink, never a log line. Production without delivery stays
 * enumeration-safe and does not mint a recovery credential.
 * Passwordless accounts (Google-only) get no link.
 */
export async function requestPasswordReset(email: string): Promise<ForgotResult> {
  if (!emailTransport()) {
    return { ok: true, emailed: false };
  }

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

  try {
    const link = authEmailLink("/reset-password", token);
    const transport = await sendTransactionalEmail({
      to: email,
      subject: "بازیابی رمز BYTE / Reset your BYTE password",
      text: `برای تغییر رمز، این لینک را باز کنید (اعتبار ۳۰ دقیقه):\n${link}\n\nOpen this link to reset your password (valid for 30 minutes):\n${link}`,
      purpose: "password-reset",
    });
    return { ok: true, emailed: transport !== "local-sink", ...(transport === "local-sink" ? { devLink: link } : {}) };
  } catch {
    await db.user.updateMany({
      where: { id: user.id, passwordResetJti: hashJti(jti) },
      data: { passwordResetJti: null, passwordResetExpires: null },
    });
    return { ok: true, emailed: false };
  }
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
    const verified = await jwtVerify(token, nextAuthSecret(), { algorithms: ["HS256"] });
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
  const consumed = await db.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id: user.id,
        passwordResetJti: hashJti(jti),
        passwordResetExpires: { gt: new Date() },
      },
      data: {
        passwordHash,
        passwordResetJti: null,
        passwordResetExpires: null,
        sessionVersion: { increment: 1 }, // stale admin//me sessions bounce
      },
    });
    if (updated.count === 1) {
      await tx.mobileRefreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return updated;
  });
  if (consumed.count !== 1) return { ok: false, reason: "invalid_or_expired" };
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
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
        passwordResetJti: null,
        passwordResetExpires: null,
      },
    });
    await tx.mobileRefreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
  return { ok: true };
}

export async function countAdmins(): Promise<number> {
  return db.user.count({ where: { role: "admin" } });
}

/**
 * Atomically claim the one-time first-admin bootstrap. A PostgreSQL advisory
 * transaction lock serializes requests before the admin count, so parallel
 * setup requests cannot both observe an empty installation and create owners.
 */
export async function createInitialAdmin(input: {
  email: string;
  username: string;
  name: string;
  password: string;
}): Promise<AdminUserRow | null> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`WITH bootstrap_lock AS (
      SELECT pg_advisory_xact_lock(1112884293, 1096041801)
    ) SELECT 1 AS locked FROM bootstrap_lock`;
    if (await tx.user.count({ where: { role: "admin" } })) return null;
    const id = randomUUID();
    const row = await tx.user.create({
      data: {
        email: input.email,
        username: input.username,
        name: input.name,
        passwordHash,
        id,
        role: "admin",
        accountCode: accountCodeFor({ userId: id, role: "admin" }),
      },
      select: USER_SELECT,
    });
    return serialize(row);
  });
}

export async function getUserByEmail(
  email: string,
): Promise<{ id: string; email: string; username: string | null; name: string | null; role: string } | null> {
  const row = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, username: true, name: true, role: true },
  });
  return row;
}

/**
 * Create a user from the admin surface. Password is hashed with the SAME
 * bcryptjs cost-10 as /api/auth/register — login compatibility guaranteed.
 */
export async function createUserAdmin(input: {
  email: string;
  username: string;
  name: string;
  password: string;
  role: AssignableRole;
  creatorEnabled?: boolean;
  verified?: boolean;
}): Promise<AdminUserRow> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  const id = randomUUID(); const row = await db.user.create({
    data: {
      email: input.email,
      username: input.username,
      name: input.name,
      passwordHash,
      id,
      role: input.role,
      accountCode: accountCodeFor({ userId: id, role: input.role }),
      creatorEnabled: input.creatorEnabled ?? false,
      ...(input.verified ? { emailVerifiedAt: new Date() } : {}),
    },
    select: USER_SELECT,
  });
  return serialize(row);
}

/** Remove only the just-created account when its required verification mail failed. */
export async function removeUnverifiedUser(id: string): Promise<void> {
  await db.user.deleteMany({ where: { id, emailVerifiedAt: null } });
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
  username: string | null;
  email: string;
  slug: string;
  title: string | null;
};

/**
 * Author-select feed for content editors: users who HAVE a public
 * profile slug. Content without a slug is never publicly attributable.
 */
export async function listAuthors(): Promise<AuthorOption[]> {
  const rows = await db.user.findMany({
    where: {
      slug: { not: null },
    },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, username: true, email: true, slug: true, title: true },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    username: r.username,
    email: r.email,
    slug: r.slug as string,
    title: r.title,
  }));
}

export type UserProfileRow = {
  id: string;
  email: string;
  username: string | null;
  role: string;
  name: string | null;
  bioFa: string | null;
  bioEn: string | null;
  editorProfile: unknown | null;
  avatar: string | null;
  title: string | null;
  slug: string | null;
  /* I1 — influencer profile */
  instagramHandle: string | null;
  instagramFollowers: number | null;
  specialty: string | null;
  isVerified: boolean;
  /* I6 — verification */
  verificationProof: string | null;
  verificationNote: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  handleCheckedAt: string | null;
  handleCheckResult: string | null;
  /* I8 — activity tier */
  activityTier: string;
  tierUpdatedAt: string | null;
  tierGraceUntil: string | null;
  createdAt: string;
  updatedAt: string;
};

const PROFILE_SELECT = {
  id: true,
  email: true,
  username: true,
  role: true,
  accountCode: true,
  name: true,
  bioFa: true,
  bioEn: true,
  editorProfile: true,
  avatar: true,
  title: true,
  slug: true,
  instagramHandle: true,
  instagramFollowers: true,
  specialty: true,
  isVerified: true,
  verificationProof: true,
  verificationNote: true,
  verifiedAt: true,
  verifiedBy: true,
  handleCheckedAt: true,
  handleCheckResult: true,
  activityTier: true,
  tierUpdatedAt: true,
  tierGraceUntil: true,
  createdAt: true,
  updatedAt: true,
} as const;

type ProfileDateKey = "createdAt" | "updatedAt" | "verifiedAt" | "handleCheckedAt" | "tierUpdatedAt" | "tierGraceUntil";

function serializeProfile(row: {
  [K in keyof typeof PROFILE_SELECT]: K extends ProfileDateKey ? Date | null : unknown;
}): UserProfileRow {
  return {
    ...(row as unknown as Omit<UserProfileRow, ProfileDateKey>),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : (row.createdAt as unknown as string),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : (row.updatedAt as unknown as string),
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    handleCheckedAt: row.handleCheckedAt ? row.handleCheckedAt.toISOString() : null,
    tierUpdatedAt: row.tierUpdatedAt ? row.tierUpdatedAt.toISOString() : null,
    tierGraceUntil: row.tierGraceUntil ? row.tierGraceUntil.toISOString() : null,
  };
}

/** Full profile for the /admin/users/[id]/edit surface (admin-only caller). */
export async function getUserProfile(id: string): Promise<UserProfileRow | null> {
  const row = await db.user.findUnique({
    where: { id },
    select: PROFILE_SELECT,
  });
  if (!row) return null;
  return serializeProfile(row);
}

export async function isUserSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const row = await db.user.findUnique({ where: { slug }, select: { id: true } });
  return !!row && row.id !== excludeId;
}

export type UserProfileUpdate = {
  name?: string | null;
  username?: string | null;
  bioFa?: string | null;
  bioEn?: string | null;
  editorProfile?: Prisma.InputJsonValue;
  avatar?: string | null;
  title?: string | null;
  slug?: string | null;
  /* I1 — influencer profile (handle already normalized by the caller) */
  instagramHandle?: string | null;
  instagramFollowers?: number | null;
  specialty?: string | null;
  isVerified?: boolean;
};

/** I1 — handle uniqueness (case-insensitive: handles are stored lowercase). */
export async function isInstagramHandleTaken(handle: string, excludeId?: string): Promise<boolean> {
  const normalized = handle.trim().toLowerCase();
  if (!normalized) return false;
  const row = await db.user.findUnique({
    where: { instagramHandle: normalized },
    select: { id: true },
  });
  return !!row && row.id !== excludeId;
}

/**
 * I1 — resolve a PUBLIC creator by Instagram handle. Returns null unless the
 * handle is set on a role=influencer account (non-influencers 404).
 */
export type PublicCreator = {
  id: string;
  name: string | null;
  username: string | null;
  instagramHandle: string;
  instagramFollowers: number | null;
  bioFa: string | null;
  bioEn: string | null;
  avatar: string | null;
  specialty: string | null;
  isVerified: boolean;
  /** I8 — activity tier (public badge for silver+) */
  activityTier: string;
};

export const findUserByInstagramHandle = cache(async (handle: string): Promise<PublicCreator | null> => {
  const normalized = handle.trim().toLowerCase();
  if (!normalized) return null;
  const row = await db.user.findFirst({
    where: { instagramHandle: normalized, creatorEnabled: true, isActive: true },
    select: {
      id: true,
      name: true,
      username: true,
      instagramHandle: true,
      instagramFollowers: true,
      bioFa: true,
      bioEn: true,
      avatar: true,
      specialty: true,
      isVerified: true,
      activityTier: true,
    },
  });
  if (!row || !row.instagramHandle) return null;
  return { ...row, instagramHandle: row.instagramHandle };
});

/**
 * I1 — write influencer profile fields. Validates through the shared zod
 * schema (THROWS on an invalid handle — the route maps that to invalid_input).
 * `instagramFollowers` is server-refresh only; the client never posts it.
 */
export async function updateInfluencerProfile(
  userId: string,
  data: Partial<InfluencerProfileInput>,
): Promise<{ ok: true } | { ok: false; reason: "not_found" }> {
  const parsed = influencerProfileSchema.parse(data);
  const patch: Record<string, unknown> = {};
  if (parsed.instagramHandle !== undefined) patch.instagramHandle = parsed.instagramHandle;
  if (parsed.instagramFollowers !== undefined) patch.instagramFollowers = parsed.instagramFollowers;
  if (parsed.bioFa !== undefined) patch.bioFa = parsed.bioFa;
  if (parsed.bioEn !== undefined) patch.bioEn = parsed.bioEn;
  if (parsed.avatar !== undefined) patch.avatar = parsed.avatar;
  if (parsed.specialty !== undefined) patch.specialty = parsed.specialty;
  if (parsed.isVerified !== undefined) patch.isVerified = parsed.isVerified;
  if (Object.keys(patch).length === 0) return { ok: true };
  try {
    await db.user.update({ where: { id: userId }, data: patch });
    return { ok: true };
  } catch {
    return { ok: false, reason: "not_found" };
  }
}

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
      select: PROFILE_SELECT,
    });
    return serializeProfile(row);
  } catch {
    // P2025 — record not found
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* I6 — INSTAGRAM HANDLE VERIFICATION                                  */
/* ------------------------------------------------------------------ */

export type VerificationQueueRow = {
  id: string;
  name: string | null;
  email: string;
  instagramHandle: string | null;
  instagramFollowers: number | null;
  verificationProof: string | null;
  verificationNote: string | null;
  handleCheckResult: string | null;
  handleCheckedAt: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
};

/** I6 — a creator submits a screenshot (+ optional note) for review. */
export async function requestVerification(
  userId: string,
  input: { proof: string; note?: string | null },
): Promise<boolean> {
  try {
    await db.user.update({
      where: { id: userId },
      data: {
        verificationProof: input.proof.trim(),
        verificationNote: input.note?.trim() || null,
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** I6 — the admin queue: unverified influencers WHO submitted proof. */
export async function listVerificationQueue(): Promise<VerificationQueueRow[]> {
  const rows = await db.user.findMany({
    where: { creatorEnabled: true, isVerified: false, verificationProof: { not: null } },
    orderBy: { updatedAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      instagramHandle: true,
      instagramFollowers: true,
      verificationProof: true,
      verificationNote: true,
      handleCheckResult: true,
      handleCheckedAt: true,
      isVerified: true,
      verifiedAt: true,
    },
  });
  return rows.map((r) => ({
    ...r,
    handleCheckedAt: r.handleCheckedAt ? r.handleCheckedAt.toISOString() : null,
    verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
  }));
}

/** I6 — admin verifies: Level 3 (only admins reach this). */
export async function verifyInfluencer(userId: string, adminId: string): Promise<boolean> {
  try {
    await db.user.update({
      where: { id: userId },
      data: { isVerified: true, verifiedAt: new Date(), verifiedBy: adminId, verificationNote: null },
    });
    return true;
  } catch {
    return false;
  }
}

/** I6 — admin rejects: records a note and CLEARS the proof (re-upload needed). */
export async function rejectVerification(userId: string, note?: string | null): Promise<boolean> {
  try {
    await db.user.update({
      where: { id: userId },
      data: {
        isVerified: false,
        verifiedAt: null,
        verifiedBy: null,
        verificationNote: note?.trim() || "Rejected — please re-submit clearer proof.",
        verificationProof: null,
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** I6 — store the automated check result (best effort). */
export async function recordHandleCheck(userId: string, result: string): Promise<void> {
  await db.user
    .update({ where: { id: userId }, data: { handleCheckResult: result, handleCheckedAt: new Date() } })
    .catch(() => undefined);
}

/** I6 — changing the handle INVALIDATES any prior verification (Level→0). */
export async function resetVerificationForHandleChange(userId: string): Promise<void> {
  await db.user
    .update({
      where: { id: userId },
      data: {
        isVerified: false,
        verifiedAt: null,
        verifiedBy: null,
        verificationProof: null,
        verificationNote: null,
        handleCheckResult: null,
        handleCheckedAt: null,
      },
    })
    .catch(() => undefined);
}

/**
 * I6 — best-effort async existence check. NEVER awaited by a route (the save
 * must not block on Instagram) and never throws.
 */
export async function runHandleCheck(userId: string, handle: string): Promise<void> {
  try {
    const { result } = await checkInstagramHandle(handle);
    await recordHandleCheck(userId, result);
  } catch {
    /* best effort — Instagram blocks us all the time */
  }
}
