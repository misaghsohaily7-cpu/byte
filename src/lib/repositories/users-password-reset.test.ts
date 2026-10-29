import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  hash: vi.fn(async () => "new-password-hash"),
}));

vi.mock("@/lib/db", () => ({ db: { user: { findUnique: mocks.findUnique, updateMany: mocks.updateMany } } }));
vi.mock("bcryptjs", () => ({ default: { hash: mocks.hash } }));

import { hashJti, nextAuthSecret, requestPasswordReset, resetPassword } from "./users";

const resetJti = "reset-jti-for-one-time-use";

async function tokenForReset() {
  return new SignJWT({ purpose: "password-reset", jti: resetJti })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("user-1")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(nextAuthSecret());
}

describe("password reset safety", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    mocks.findUnique.mockReset();
    mocks.updateMany.mockReset();
    mocks.hash.mockReset().mockResolvedValue("new-password-hash");
  });
  it("does not create a recovery credential in production without a mail transport", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(requestPasswordReset("user@example.com")).resolves.toEqual({ ok: true, emailed: false });
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("consumes a valid reset token atomically and increments the session version", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "user-1",
      passwordResetJti: hashJti(resetJti),
      passwordResetExpires: new Date(Date.now() + 60_000),
    });
    mocks.updateMany.mockResolvedValue({ count: 1 });

    await expect(resetPassword(await tokenForReset(), "new-password-123")).resolves.toEqual({ ok: true });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "user-1", passwordResetJti: hashJti(resetJti), passwordResetExpires: { gt: expect.any(Date) } }),
      data: expect.objectContaining({
        passwordHash: "new-password-hash",
        passwordResetJti: null,
        passwordResetExpires: null,
        sessionVersion: { increment: 1 },
      }),
    }));
  });

  it("rejects a token if another request already consumed it", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "user-1",
      passwordResetJti: hashJti(resetJti),
      passwordResetExpires: new Date(Date.now() + 60_000),
    });
    mocks.updateMany.mockResolvedValue({ count: 0 });

    await expect(resetPassword(await tokenForReset(), "new-password-123")).resolves.toEqual({
      ok: false,
      reason: "invalid_or_expired",
    });
  });
});
