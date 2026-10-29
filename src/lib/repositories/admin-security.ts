import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { emailTransport, sendTransactionalEmail } from "@/lib/email/provider";
import { decryptTotpSecret, encryptTotpSecret, generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, isEqualSecret, verifyTotpCode } from "@/lib/admin-mfa";

const SETUP_TTL_MS = 10 * 60_000;
const LOCK_MS = 15 * 60_000;
const MAX_FAILURES = 5;

export type AdminSecurityResult =
  | { ok: true; recoveryCodes?: string[] }
  | { ok: false; reason: "invalid" | "locked" | "not_found" | "conflict" | "unavailable" };

export async function getAdminSecurityStatus(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, email: true, adminMfaEnabledAt: true },
  });
  if (!user || user.role !== "admin") return null;
  const [unusedRecoveryCodes, sessions] = await Promise.all([
    db.adminMfaRecoveryCode.count({ where: { userId, usedAt: null } }),
    db.adminSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true, expiresAt: true, mfaVerifiedAt: true },
    }),
  ]);
  return {
    enabled: Boolean(user.adminMfaEnabledAt),
    enabledAt: user.adminMfaEnabledAt?.toISOString() ?? null,
    recoveryCodesRemaining: unusedRecoveryCodes,
    sessions: sessions.map((item) => ({ ...item, createdAt: item.createdAt.toISOString(), lastSeenAt: item.lastSeenAt.toISOString(), expiresAt: item.expiresAt.toISOString() })),
  };
}

async function verifyPassword(userId: string, password: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true, passwordHash: true, adminMfaFailedAttempts: true, adminMfaLockedUntil: true } });
  if (!user || user.role !== "admin" || !user.isActive || !user.passwordHash) return false;
  const now = new Date();
  if (user.adminMfaLockedUntil && user.adminMfaLockedUntil > now) return false;
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    await recordFailedAttempt(userId, user.adminMfaFailedAttempts, now);
    return false;
  }
  await db.user.updateMany({
    where: { id: userId, adminMfaFailedAttempts: user.adminMfaFailedAttempts, OR: [{ adminMfaLockedUntil: null }, { adminMfaLockedUntil: { lte: now } }] },
    data: { adminMfaFailedAttempts: 0, adminMfaLockedUntil: null },
  });
  return true;
}

async function recordFailedAttempt(userId: string, currentFailures: number, now = new Date()) {
  const failures = currentFailures + 1;
  return db.user.updateMany({
    where: { id: userId, adminMfaFailedAttempts: currentFailures, OR: [{ adminMfaLockedUntil: null }, { adminMfaLockedUntil: { lte: now } }] },
    data: { adminMfaFailedAttempts: failures, adminMfaLockedUntil: failures >= MAX_FAILURES ? new Date(now.getTime() + LOCK_MS) : null },
  });
}

export async function beginAdminMfaSetup(userId: string, password: string, email: string): Promise<AdminSecurityResult & { secret?: string; otpauthUrl?: string }> {
  if (!(await verifyPassword(userId, password))) return { ok: false, reason: "invalid" };
  const secret = generateTotpSecret();
  const expiresAt = new Date(Date.now() + SETUP_TTL_MS);
  const result = await db.user.updateMany({
    where: { id: userId, role: "admin", isActive: true, adminMfaEnabledAt: null },
    data: { adminMfaPendingSecretEncrypted: encryptTotpSecret(secret), adminMfaPendingExpires: expiresAt },
  });
  if (result.count !== 1) return { ok: false, reason: "conflict" };
  const label = encodeURIComponent(`BYTE:${email}`);
  const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=BYTE&algorithm=SHA1&digits=6&period=30`;
  return { ok: true, secret, otpauthUrl };
}

export async function confirmAdminMfaSetup(input: {
  userId: string;
  sessionId: string;
  password: string;
  code: string;
}): Promise<AdminSecurityResult> {
  if (!(await verifyPassword(input.userId, input.password))) return { ok: false, reason: "invalid" };
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { email: true, role: true, adminMfaPendingSecretEncrypted: true, adminMfaPendingExpires: true },
  });
  if (!user || user.role !== "admin" || !user.adminMfaPendingSecretEncrypted || !user.adminMfaPendingExpires || user.adminMfaPendingExpires <= new Date()) {
    return { ok: false, reason: "not_found" };
  }
  let secret: string;
  try { secret = decryptTotpSecret(user.adminMfaPendingSecretEncrypted); } catch { return { ok: false, reason: "unavailable" }; }
  const step = verifyTotpCode(secret, input.code);
  if (step === null) {
    const failure = await db.user.findUnique({ where: { id: input.userId }, select: { adminMfaFailedAttempts: true, adminMfaLockedUntil: true } });
    if (failure?.adminMfaLockedUntil && failure.adminMfaLockedUntil > new Date()) return { ok: false, reason: "locked" };
    await recordFailedAttempt(input.userId, failure?.adminMfaFailedAttempts ?? 0);
    return { ok: false, reason: "invalid" };
  }

  const recoveryCodes = generateRecoveryCodes();
  try {
    await db.$transaction(async (tx) => {
      const activated = await tx.user.updateMany({
        where: {
          id: input.userId,
          role: "admin",
          adminMfaEnabledAt: null,
          adminMfaPendingSecretEncrypted: user.adminMfaPendingSecretEncrypted,
          adminMfaPendingExpires: { gt: new Date() },
        },
        data: {
          adminMfaSecretEncrypted: user.adminMfaPendingSecretEncrypted,
          adminMfaEnabledAt: new Date(),
          adminMfaLastStep: BigInt(step),
          adminMfaPendingSecretEncrypted: null,
          adminMfaPendingExpires: null,
          adminMfaFailedAttempts: 0,
          adminMfaLockedUntil: null,
        },
      });
      if (activated.count !== 1) throw new Error("admin_mfa_conflict");
      await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: input.userId } });
      await tx.adminMfaRecoveryCode.createMany({ data: recoveryCodes.map((code) => ({ userId: input.userId, codeHash: hashRecoveryCode(code) })) });
      const session = await tx.adminSession.updateMany({
        where: { id: input.sessionId, userId: input.userId, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { mfaVerifiedAt: new Date(), lastSeenAt: new Date() },
      });
      if (session.count !== 1) throw new Error("admin_session_missing");
      await tx.adminAuditEvent.create({
        data: { actorId: input.userId, action: "admin_mfa_enabled", entityType: "user_security", entityId: input.userId, beforeJson: { enabled: false }, afterJson: { enabled: true, recoveryCodeCount: recoveryCodes.length } },
      });
    });
  } catch {
    return { ok: false, reason: "conflict" };
  }
  await sendAdminSecurityAlert(user.email, "Two-factor authentication was enabled on your BYTE admin account.");
  return { ok: true, recoveryCodes };
}

type VerifyFactorResult = { ok: true } | { ok: false; reason: "invalid" | "locked" | "not_found" | "conflict" };

async function consumeFactor(tx: Prisma.TransactionClient, userId: string, code: string): Promise<VerifyFactorResult> {
    const now = new Date();
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { role: true, isActive: true, adminMfaEnabledAt: true, adminMfaSecretEncrypted: true, adminMfaLastStep: true, adminMfaFailedAttempts: true, adminMfaLockedUntil: true },
    });
    if (!user || user.role !== "admin" || !user.isActive || !user.adminMfaEnabledAt || !user.adminMfaSecretEncrypted) return { ok: false, reason: "not_found" };
    if (user.adminMfaLockedUntil && user.adminMfaLockedUntil > now) return { ok: false, reason: "locked" };

    let acceptedStep: number | null = null;
    try {
      acceptedStep = verifyTotpCode(decryptTotpSecret(user.adminMfaSecretEncrypted), code, now.getTime(), user.adminMfaLastStep === null ? -1 : Number(user.adminMfaLastStep));
    } catch {
      acceptedStep = null;
    }

    let valid = false;
    if (acceptedStep !== null) {
      const consumed = await tx.user.updateMany({
        where: {
          id: userId,
          adminMfaLastStep: user.adminMfaLastStep,
          adminMfaFailedAttempts: user.adminMfaFailedAttempts,
          OR: [{ adminMfaLockedUntil: null }, { adminMfaLockedUntil: { lte: now } }],
        },
        data: { adminMfaLastStep: BigInt(acceptedStep), adminMfaFailedAttempts: 0, adminMfaLockedUntil: null },
      });
      valid = consumed.count === 1;
    } else {
      const normalized = code.trim().replace(/[\s-]/g, "").toUpperCase();
      if (/^[A-F0-9]{16}$/.test(normalized)) {
        const recovery = await tx.adminMfaRecoveryCode.updateMany({
          where: { userId, codeHash: hashRecoveryCode(normalized), usedAt: null },
          data: { usedAt: now },
        });
        if (recovery.count === 1) {
          const unlocked = await tx.user.updateMany({
            where: { id: userId, adminMfaFailedAttempts: user.adminMfaFailedAttempts, adminMfaLockedUntil: user.adminMfaLockedUntil },
            data: { adminMfaFailedAttempts: 0, adminMfaLockedUntil: null },
          });
          valid = unlocked.count === 1;
        }
      }
    }

    if (valid) return { ok: true };
    const nextFailures = user.adminMfaFailedAttempts + 1;
    const failed = await tx.user.updateMany({
      where: {
        id: userId,
        adminMfaFailedAttempts: user.adminMfaFailedAttempts,
        OR: [{ adminMfaLockedUntil: null }, { adminMfaLockedUntil: { lte: now } }],
      },
      data: {
        adminMfaFailedAttempts: nextFailures,
        adminMfaLockedUntil: nextFailures >= MAX_FAILURES ? new Date(now.getTime() + LOCK_MS) : null,
      },
    });
    return failed.count === 1 && nextFailures >= MAX_FAILURES ? { ok: false, reason: "locked" } : { ok: false, reason: "invalid" };

}

export async function verifyAdminMfaSession(input: { userId: string; sessionId: string; code: string }): Promise<AdminSecurityResult> {
  const result = await db.$transaction(async (tx) => {
    const now = new Date();
    // Take a row lock before consuming the one-time factor. Revocation and
    // MFA verification now serialize, so a revoked session cannot burn a code.
    const reserved = await tx.adminSession.updateMany({
      where: { id: input.sessionId, userId: input.userId, revokedAt: null, expiresAt: { gt: now }, mfaVerifiedAt: null },
      data: { lastSeenAt: now },
    });
    if (reserved.count !== 1) {
      const existing = await tx.adminSession.findFirst({
        where: { id: input.sessionId, userId: input.userId, revokedAt: null, expiresAt: { gt: now }, mfaVerifiedAt: { not: null } },
        select: { id: true },
      });
      return existing ? { ok: true as const } : { ok: false as const, reason: "not_found" as const };
    }
    const factor = await consumeFactor(tx, input.userId, input.code);
    if (!factor.ok) return factor;
    const accepted = await tx.adminSession.updateMany({
      where: { id: input.sessionId, userId: input.userId, revokedAt: null, expiresAt: { gt: new Date() }, mfaVerifiedAt: null },
      data: { mfaVerifiedAt: new Date(), lastSeenAt: new Date() },
    });
    if (accepted.count !== 1) throw new Error("admin_session_verification_conflict");
    await tx.adminAuditEvent.create({ data: { actorId: input.userId, action: "admin_mfa_verified", entityType: "admin_session", entityId: input.sessionId, afterJson: { verified: true } } });
    return { ok: true as const };
  }).catch(() => ({ ok: false as const, reason: "conflict" as const }));
  if (!result.ok) return result;
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { email: true } });
  if (user) await sendAdminSecurityAlert(user.email, "A new admin session completed two-factor authentication.");
  return { ok: true };
}

export async function disableAdminMfa(input: { userId: string; sessionId: string; password: string; code: string }): Promise<AdminSecurityResult> {
  if (!(await verifyPassword(input.userId, input.password))) return { ok: false, reason: "invalid" };
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { email: true } });
  const result = await db.$transaction(async (tx) => {
    const factor = await consumeFactor(tx, input.userId, input.code);
    if (!factor.ok) return factor;
    const changed = await tx.user.updateMany({
      where: { id: input.userId, role: "admin", adminMfaEnabledAt: { not: null } },
      data: { adminMfaSecretEncrypted: null, adminMfaEnabledAt: null, adminMfaLastStep: null, adminMfaPendingSecretEncrypted: null, adminMfaPendingExpires: null, adminMfaFailedAttempts: 0, adminMfaLockedUntil: null, sessionVersion: { increment: 1 } },
    });
    if (changed.count !== 1) throw new Error("admin_mfa_disable_conflict");
    await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: input.userId } });
    await tx.adminSession.updateMany({ where: { userId: input.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.adminAuditEvent.create({ data: { actorId: input.userId, action: "admin_mfa_disabled", entityType: "user_security", entityId: input.userId, beforeJson: { enabled: true }, afterJson: { enabled: false } } });
    return { ok: true as const };
  }).catch(() => ({ ok: false as const, reason: "conflict" as const }));
  if (!result.ok) return result;
  if (user) await sendAdminSecurityAlert(user.email, "Two-factor authentication was disabled on your BYTE admin account.");
  return { ok: true };
}

export async function recoverAdminMfa(input: { userId: string; password: string; recoveryToken: string }): Promise<AdminSecurityResult> {
  const expected = process.env.ADMIN_MFA_RECOVERY_TOKEN;
  if (!expected || !isEqualSecret(input.recoveryToken, expected)) return { ok: false, reason: "unavailable" };
  if (!(await verifyPassword(input.userId, input.password))) return { ok: false, reason: "invalid" };
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { email: true, role: true } });
  if (!user || user.role !== "admin") return { ok: false, reason: "not_found" };
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: input.userId },
      data: { adminMfaSecretEncrypted: null, adminMfaEnabledAt: null, adminMfaLastStep: null, adminMfaPendingSecretEncrypted: null, adminMfaPendingExpires: null, adminMfaFailedAttempts: 0, adminMfaLockedUntil: null, sessionVersion: { increment: 1 } },
    });
    await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: input.userId } });
    await tx.adminSession.updateMany({ where: { userId: input.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.adminAuditEvent.create({ data: { actorId: input.userId, action: "admin_mfa_recovered", entityType: "user_security", entityId: input.userId, beforeJson: { mfaCleared: true }, afterJson: { mfaEnabled: false, sessionsRevoked: true } } });
  });
  await sendAdminSecurityAlert(user.email, "Admin two-factor authentication recovery was used. All sessions were revoked.");
  return { ok: true };
}

export async function revokeAdminSession(userId: string, sessionId: string): Promise<boolean> {
  const result = await db.adminSession.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count) await db.adminAuditEvent.create({ data: { actorId: userId, action: "admin_session_revoked", entityType: "admin_session", entityId: sessionId, afterJson: { revoked: true } } });
  return result.count === 1;
}

async function sendAdminSecurityAlert(to: string, text: string): Promise<void> {
  if (!emailTransport()) return;
  await sendTransactionalEmail({ to, subject: "BYTE admin security alert", text, purpose: "security-alert" }).catch(() => undefined);
}

export function createAdminSessionId(): string {
  return randomBytes(24).toString("base64url");
}
