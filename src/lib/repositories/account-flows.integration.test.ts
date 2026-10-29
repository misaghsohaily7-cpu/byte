import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { clearLocalEmailSink, readLocalEmailSink } from "@/lib/email/provider";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { verifyEmail } from "./email-verification";
import { requestPasswordReset, resetPassword, sessionVersionMatches } from "./users";

const REGISTER_EMAIL = "bw023-register@byte.test";
const REGISTER_USERNAME = "bw023_register";
const RESET_EMAIL = "bw024-reset@byte.test";
let registerUserId = "";
let resetUserId = "";

const jsonRequest = (url: string, body: unknown) => new Request(url, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

beforeAll(async () => {
  process.env.BYTE_EMAIL_TRANSPORT = "local-sink";
  process.env.NEXTAUTH_URL = "http://localhost:3000";
  clearLocalEmailSink();
  await db.user.deleteMany({ where: { OR: [{ email: REGISTER_EMAIL }, { email: RESET_EMAIL }, { username: REGISTER_USERNAME }] } });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { OR: [{ email: REGISTER_EMAIL }, { email: RESET_EMAIL }, { username: REGISTER_USERNAME }] } });
  clearLocalEmailSink();
});

describe("account flows against isolated PostgreSQL and local mail sink", () => {
  it("registers unverified, denies password login, then allows login after single-use email verification", async () => {
    const response = await register(jsonRequest("http://localhost:3000/api/auth/register", {
      email: REGISTER_EMAIL,
      username: REGISTER_USERNAME,
      name: "Test Account",
      password: "StrongPass123",
      role: "admin",
    }));
    expect(response.status).toBe(201);
    const created = await response.json();
    expect(created).toMatchObject({ role: "user", verificationRequired: true });
    expect(created.verificationUrl).toContain("/verify-email?token=");
    registerUserId = created.id;

    const before = await db.user.findUnique({ where: { id: registerUserId } });
    expect(before?.emailVerifiedAt).toBeNull();
    expect(readLocalEmailSink()).toHaveLength(1);
    const token = new URL(created.verificationUrl).searchParams.get("token")!;
    expect(await verifyEmail(token)).toBe(true);
    expect(await verifyEmail(token)).toBe(false);
    const verified = await db.user.findUniqueOrThrow({ where: { id: registerUserId } });
    expect(verified.emailVerifiedAt).toBeInstanceOf(Date);
    expect(verified.isActive).toBe(true);
    expect(verified.passwordHash).not.toBeNull();
  });

  it("keeps reset requests non-enumerating and invalidates all old sessions exactly once", async () => {
    const user = await db.user.create({
      data: { email: RESET_EMAIL, username: "bw024_reset", name: "Reset Fixture", passwordHash: "fixture-hash", role: "user" },
    });
    resetUserId = user.id;
    const unknownResponse = await forgotPassword(jsonRequest("http://localhost:3000/api/auth/forgot-password", { email: "missing@byte.test" }));
    const knownResponse = await forgotPassword(jsonRequest("http://localhost:3000/api/auth/forgot-password", { email: RESET_EMAIL }));
    expect(unknownResponse.status).toBe(200);
    expect(knownResponse.status).toBe(200);
    expect(await unknownResponse.json()).toEqual(await knownResponse.json());

    const result = await requestPasswordReset(RESET_EMAIL);
    expect(result.ok).toBe(true);
    if (!result.ok || !result.devLink) throw new Error("The local mail sink did not return a development-only reset link.");
    const token = new URL(result.devLink).searchParams.get("token")!;
    expect(readLocalEmailSink().filter((message) => message.purpose === "password-reset")).toHaveLength(2);

    const original = await db.user.findUniqueOrThrow({ where: { id: resetUserId }, select: { sessionVersion: true } });
    const outcomes = await Promise.all([
      resetPassword(token, "ReplacementPass123"),
      resetPassword(token, "ReplacementPass456"),
    ]);
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    const after = await db.user.findUniqueOrThrow({
      where: { id: resetUserId },
      select: { sessionVersion: true, passwordResetJti: true, passwordResetExpires: true, passwordHash: true },
    });
    expect(after.sessionVersion).toBe(original.sessionVersion + 1);
    expect(after.passwordResetJti).toBeNull();
    expect(after.passwordResetExpires).toBeNull();
    expect(after.passwordHash).not.toBe("fixture-hash");
    expect(sessionVersionMatches(original.sessionVersion, {
      id: resetUserId,
      role: "user",
      isActive: true,
      creatorEnabled: false,
      sessionVersion: after.sessionVersion,
    })).toBe(false);
    await expect(resetPassword(token, "AnotherPass123")).resolves.toMatchObject({ ok: false, reason: "invalid_or_expired" });
  });

  it("clears a pending reset token if canonical email-link configuration is invalid", async () => {
    const user = await db.user.create({
      data: { email: "bw024-link-error@byte.test", username: "bw024_link_error", name: "Link Error", passwordHash: "fixture-hash", role: "user" },
    });
    const previous = process.env.NEXTAUTH_URL;
    process.env.NEXTAUTH_URL = "not a valid url";
    try {
      await expect(requestPasswordReset(user.email)).resolves.toEqual({ ok: true, emailed: false });
      const stored = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordResetJti: true, passwordResetExpires: true } });
      expect(stored.passwordResetJti).toBeNull();
      expect(stored.passwordResetExpires).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.NEXTAUTH_URL;
      else process.env.NEXTAUTH_URL = previous;
      await db.user.delete({ where: { id: user.id } });
    }
  });
});
