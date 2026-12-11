import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jwtVerify, SignJWT } from "jose";
import { db } from "@/lib/db";
import { clearLocalEmailSink, readLocalEmailSink } from "@/lib/email/provider";
import { hashJti, nextAuthSecret } from "@/lib/repositories/users";
import { requestEmailVerification, verifyEmail } from "./email-verification";

const EMAIL = "bw023-verify@byte.test";
let userId = "";

beforeAll(async () => {
  clearLocalEmailSink();
  await db.user.deleteMany({ where: { email: EMAIL } });
  const user = await db.user.create({ data: { email: EMAIL, username: "bw023_verify", role: "user", passwordHash: "fixture-hash" } });
  userId = user.id;
});

afterAll(async () => {
  await db.user.deleteMany({ where: { id: userId } });
  clearLocalEmailSink();
});

describe("email verification on isolated PostgreSQL", () => {
  it("stores only a hashed single-use token and delivers the confirmation through the sink", async () => {
    const sent = await requestEmailVerification(userId, EMAIL);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.localLink).toContain("/verify-email?token=");
    expect(readLocalEmailSink()).toHaveLength(1);
    const message = readLocalEmailSink()[0];
    expect(message).toMatchObject({ to: EMAIL, purpose: "verify-email" });
    const token = new URL(sent.localLink!).searchParams.get("token")!;
    const { payload } = await jwtVerify(token, nextAuthSecret());
    const stored = await db.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true, emailVerificationJti: true, emailVerificationExpires: true } });
    expect(stored?.emailVerifiedAt).toBeNull();
    expect(stored?.emailVerificationJti).toBe(hashJti(String(payload.jti)));
    expect(stored?.emailVerificationExpires?.getTime()).toBeGreaterThan(Date.now());

    const results = await Promise.all([verifyEmail(token), verifyEmail(token)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const verified = await db.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true, emailVerificationJti: true, emailVerificationExpires: true } });
    expect(verified?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(verified?.emailVerificationJti).toBeNull();
    expect(verified?.emailVerificationExpires).toBeNull();
    await expect(verifyEmail(token)).resolves.toBe(false);
  });

  it("rejects expired, malformed and wrong-purpose tokens", async () => {
    const expiredJti = "expired-verification-jti";
    await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: null, emailVerificationJti: hashJti(expiredJti), emailVerificationExpires: new Date(Date.now() - 1000) } });
    const expired = await new SignJWT({ purpose: "email-verification", jti: expiredJti }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) - 1).sign(nextAuthSecret());
    await expect(verifyEmail(expired)).resolves.toBe(false);
    await expect(verifyEmail("invalid-token-value".repeat(3))).resolves.toBe(false);
    const resetPurpose = await new SignJWT({ purpose: "password-reset", jti: expiredJti }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("5m").sign(nextAuthSecret());
    await expect(verifyEmail(resetPurpose)).resolves.toBe(false);
    const wrongAlg = await new SignJWT({ purpose: "email-verification", jti: expiredJti }).setProtectedHeader({ alg: "HS384" }).setSubject(userId).setIssuedAt().setExpirationTime("5m").sign(nextAuthSecret());
    await expect(verifyEmail(wrongAlg)).resolves.toBe(false);
  });

  it("clears a pending verification token if link generation fails", async () => {
    const previous = process.env.NEXTAUTH_URL;
    process.env.NEXTAUTH_URL = "not a valid url";
    try {
      await expect(requestEmailVerification(userId, EMAIL)).resolves.toMatchObject({ ok: false, reason: "unavailable" });
      const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { emailVerificationJti: true, emailVerificationExpires: true } });
      expect(user.emailVerificationJti).toBeNull();
      expect(user.emailVerificationExpires).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.NEXTAUTH_URL;
      else process.env.NEXTAUTH_URL = previous;
    }
  });
});
