import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { clearLocalEmailSink } from "@/lib/email/provider";
import { createTotpCode, decryptTotpSecret, encryptTotpSecret, generateTotpSecret, hashRecoveryCode } from "@/lib/admin-mfa";
import { beginAdminMfaSetup, confirmAdminMfaSetup, disableAdminMfa, getAdminSecurityStatus, recoverAdminMfa, revokeAdminSession, verifyAdminMfaSession } from "./admin-security";

const EMAIL = "bw025-mfa@byte.test";
const PASSWORD = "ByteAdminStrongPass123";
let userId = "";
const expiresAt = () => new Date(Date.now() + 30 * 24 * 60 * 60_000);
function wrongTotp(secret: string) {
  const now = Date.now();
  const current = Math.floor(now / 30_000);
  const valid = new Set([current - 1, current, current + 1].map((step) => createTotpCode(secret, step)));
  for (let candidate = 0; candidate < 1_000_000; candidate += 1) {
    const code = String(candidate).padStart(6, "0");
    if (!valid.has(code)) return code;
  }
  throw new Error("Could not find a test-only invalid TOTP value.");
}

beforeAll(async () => {
  process.env.BYTE_EMAIL_TRANSPORT = "sink";
  clearLocalEmailSink();
  await db.user.deleteMany({ where: { email: EMAIL } });
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const user = await db.user.create({ data: { email: EMAIL, username: "bw025_mfa", name: "MFA Fixture", passwordHash, role: "admin", emailVerifiedAt: new Date() } });
  userId = user.id;
});

afterAll(async () => {
  if (userId) await db.user.deleteMany({ where: { id: userId } });
  clearLocalEmailSink();
});

async function createSession() {
  return db.adminSession.create({ data: { userId, expiresAt: expiresAt(), userAgent: "BW test" } });
}

describe("admin MFA and revocable sessions on isolated PostgreSQL", () => {
  it("enrolls encrypted TOTP, returns one-time recovery codes, prevents replay, and revokes sessions", async () => {
    const setupSession = await createSession();
    await expect(beginAdminMfaSetup(userId, "wrong password", EMAIL)).resolves.toMatchObject({ ok: false, reason: "invalid" });
    const setup = await beginAdminMfaSetup(userId, PASSWORD, EMAIL);
    expect(setup.ok).toBe(true);
    if (!setup.ok || !setup.secret) throw new Error("Expected a local TOTP setup challenge.");
    const step = Math.floor(Date.now() / 30_000);
    const confirmation = await confirmAdminMfaSetup({ userId, sessionId: setupSession.id, password: PASSWORD, code: createTotpCode(setup.secret, step) });
    expect(confirmation.ok).toBe(true);
    if (!confirmation.ok || !confirmation.recoveryCodes) throw new Error("Expected recovery codes on first enrollment.");
    expect(confirmation.recoveryCodes).toHaveLength(10);

    const stored = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { adminMfaSecretEncrypted: true, adminMfaEnabledAt: true, adminMfaLastStep: true, sessionVersion: true } });
    expect(stored.adminMfaEnabledAt).toBeInstanceOf(Date);
    expect(stored.adminMfaSecretEncrypted).not.toContain(setup.secret);
    expect(decryptTotpSecret(stored.adminMfaSecretEncrypted!)).toBe(setup.secret);
    expect(stored.adminMfaLastStep).toBe(BigInt(step));
    await expect(getAdminSecurityStatus(userId)).resolves.toMatchObject({ enabled: true, recoveryCodesRemaining: 10 });

    const concurrentA = await createSession();
    const concurrentB = await createSession();
    const nextStep = step + 1;
    const repeatedCode = createTotpCode(setup.secret, nextStep);
    const concurrent = await Promise.all([
      verifyAdminMfaSession({ userId, sessionId: concurrentA.id, code: repeatedCode }),
      verifyAdminMfaSession({ userId, sessionId: concurrentB.id, code: repeatedCode }),
    ]);
    expect(concurrent.filter((result) => result.ok)).toHaveLength(1);
    expect(concurrent.filter((result) => !result.ok)).toHaveLength(1);

    const recoverySession = await createSession();
    await expect(verifyAdminMfaSession({ userId, sessionId: recoverySession.id, code: confirmation.recoveryCodes[0] })).resolves.toMatchObject({ ok: true });
    const replaySession = await createSession();
    await expect(verifyAdminMfaSession({ userId, sessionId: replaySession.id, code: confirmation.recoveryCodes[0] })).resolves.toMatchObject({ ok: false, reason: "invalid" });
    await expect(getAdminSecurityStatus(userId)).resolves.toMatchObject({ recoveryCodesRemaining: 9 });

    const beforeDisable = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { sessionVersion: true } });
    const disable = await disableAdminMfa({ userId, sessionId: recoverySession.id, password: PASSWORD, code: confirmation.recoveryCodes[1] });
    expect(disable.ok).toBe(true);
    const afterDisable = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { sessionVersion: true, adminMfaEnabledAt: true, adminMfaSecretEncrypted: true } });
    expect(afterDisable.sessionVersion).toBe(beforeDisable.sessionVersion + 1);
    expect(afterDisable.adminMfaEnabledAt).toBeNull();
    expect(afterDisable.adminMfaSecretEncrypted).toBeNull();
    expect(await db.adminSession.count({ where: { userId, revokedAt: null } })).toBe(0);

    const relogin = await createSession();
    expect(await revokeAdminSession(userId, relogin.id)).toBe(true);
    await expect(db.adminSession.findUniqueOrThrow({ where: { id: relogin.id }, select: { revokedAt: true } })).resolves.toMatchObject({ revokedAt: expect.any(Date) });
  });

  it("locks repeated invalid codes and does not disclose or accept a missing factor", async () => {
    await db.user.update({ where: { id: userId }, data: { adminMfaFailedAttempts: 0, adminMfaLockedUntil: null } });
    const session = await createSession();
    const setup = await beginAdminMfaSetup(userId, PASSWORD, EMAIL);
    expect(setup.ok).toBe(true);
    if (!setup.ok || !setup.secret) throw new Error("Expected a TOTP setup challenge.");
    const step = Math.floor(Date.now() / 30_000);
    const confirmed = await confirmAdminMfaSetup({ userId, sessionId: session.id, password: PASSWORD, code: createTotpCode(setup.secret, step) });
    expect(confirmed.ok).toBe(true);
    const challenge = await createSession();
    for (let index = 0; index < 4; index += 1) {
      await expect(verifyAdminMfaSession({ userId, sessionId: challenge.id, code: wrongTotp(setup.secret) })).resolves.toMatchObject({ ok: false, reason: "invalid" });
    }
    await expect(verifyAdminMfaSession({ userId, sessionId: challenge.id, code: wrongTotp(setup.secret) })).resolves.toMatchObject({ ok: false, reason: "locked" });
    await expect(verifyAdminMfaSession({ userId, sessionId: challenge.id, code: createTotpCode(setup.secret, step + 1) })).resolves.toMatchObject({ ok: false, reason: "locked" });
  });

  it("uses a configured recovery secret, clears MFA, revokes sessions, and writes a safe audit event", async () => {
    const previousRecoveryToken = process.env.ADMIN_MFA_RECOVERY_TOKEN;
    process.env.ADMIN_MFA_RECOVERY_TOKEN = "test-only-admin-recovery-token";
    try {
      const secret = generateTotpSecret();
      const before = await db.user.update({
        where: { id: userId },
        data: {
          adminMfaSecretEncrypted: encryptTotpSecret(secret),
          adminMfaEnabledAt: new Date(),
          adminMfaLastStep: BigInt(Math.floor(Date.now() / 30_000)),
          adminMfaFailedAttempts: 0,
          adminMfaLockedUntil: null,
          sessionVersion: { increment: 1 },
        },
        select: { sessionVersion: true },
      });
      await db.adminMfaRecoveryCode.deleteMany({ where: { userId } });
      await db.adminMfaRecoveryCode.create({ data: { userId, codeHash: hashRecoveryCode("test-recovery-code") } });
      const activeSession = await createSession();

      await expect(recoverAdminMfa({ userId, password: PASSWORD, recoveryToken: "wrong-token" })).resolves.toMatchObject({ ok: false, reason: "unavailable" });
      await expect(recoverAdminMfa({ userId, password: "wrong-password", recoveryToken: process.env.ADMIN_MFA_RECOVERY_TOKEN })).resolves.toMatchObject({ ok: false, reason: "invalid" });
      await expect(recoverAdminMfa({ userId, password: PASSWORD, recoveryToken: process.env.ADMIN_MFA_RECOVERY_TOKEN })).resolves.toMatchObject({ ok: true });

      const after = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { adminMfaEnabledAt: true, adminMfaSecretEncrypted: true, adminMfaLastStep: true, sessionVersion: true } });
      expect(after).toMatchObject({ adminMfaEnabledAt: null, adminMfaSecretEncrypted: null, adminMfaLastStep: null, sessionVersion: before.sessionVersion + 1 });
      await expect(db.adminSession.findUniqueOrThrow({ where: { id: activeSession.id }, select: { revokedAt: true } })).resolves.toMatchObject({ revokedAt: expect.any(Date) });
      await expect(db.adminMfaRecoveryCode.count({ where: { userId, usedAt: null } })).resolves.toBe(0);
      const audit = await db.adminAuditEvent.findFirstOrThrow({ where: { actorId: userId, action: "admin_mfa_recovered", entityId: userId }, orderBy: { createdAt: "desc" } });
      expect(audit.beforeJson).toEqual({ mfaCleared: true });
      expect(audit.afterJson).toEqual({ mfaEnabled: false, sessionsRevoked: true });
      expect(JSON.stringify(audit)).not.toContain("test-only-admin-recovery-token");
      expect(JSON.stringify(audit)).not.toContain(PASSWORD);
    } finally {
      if (previousRecoveryToken === undefined) delete process.env.ADMIN_MFA_RECOVERY_TOKEN;
      else process.env.ADMIN_MFA_RECOVERY_TOKEN = previousRecoveryToken;
    }
  });
});
