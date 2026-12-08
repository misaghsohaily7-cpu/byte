import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  mobileRefreshUpdateMany: vi.fn(),
  hash: vi.fn(async () => "new-password-hash"),
}));

const dbMock = vi.hoisted(() => {
  const tx = {
    user: { findUnique: mocks.findUnique, updateMany: mocks.updateMany },
    mobileRefreshToken: { updateMany: mocks.mobileRefreshUpdateMany },
  };
  return {
    ...tx,
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
});

vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("bcryptjs", () => ({ default: { hash: mocks.hash } }));

import { hashJti, nextAuthSecret, requestPasswordReset, resetPassword } from "./users";

const resetJti = "reset-jti-for-one-time-use";

async function tokenForReset(alg: "HS256" | "HS384" = "HS256") {
  return new SignJWT({ purpose: "password-reset", jti: resetJti })
    .setProtectedHeader({ alg })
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
    mocks.mobileRefreshUpdateMany.mockReset().mockResolvedValue({ count: 0 });
    dbMock.$transaction.mockClear();
    mocks.hash.mockReset().mockResolvedValue("new-password-hash");
  });
  it("does not create a recovery credential in production without a mail transport", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(requestPasswordReset("user@example.com")).resolves.toEqual({ ok: true, emailed: false });
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("consumes a valid reset token atomically, increments sessionVersion, and revokes mobile refresh tokens", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "user-1",
      passwordResetJti: hashJti(resetJti),
      passwordResetExpires: new Date(Date.now() + 60_000),
    });
    mocks.updateMany.mockResolvedValue({ count: 1 });

    await expect(resetPassword(await tokenForReset(), "new-password-123")).resolves.toEqual({ ok: true });
    expect(dbMock.$transaction).toHaveBeenCalledOnce();
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "user-1", passwordResetJti: hashJti(resetJti), passwordResetExpires: { gt: expect.any(Date) } }),
      data: expect.objectContaining({
        passwordHash: "new-password-hash",
        passwordResetJti: null,
        passwordResetExpires: null,
        sessionVersion: { increment: 1 },
      }),
    }));
    expect(mocks.mobileRefreshUpdateMany).toHaveBeenCalledWith({
      where: { userId: "user-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("rejects a token if another request already consumed it without revoking mobile tokens", async () => {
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
    expect(mocks.mobileRefreshUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects reset tokens signed with non-HS256 algorithms", async () => {
    await expect(resetPassword(await tokenForReset("HS384"), "new-password-123")).resolves.toEqual({
      ok: false,
      reason: "invalid_or_expired",
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
