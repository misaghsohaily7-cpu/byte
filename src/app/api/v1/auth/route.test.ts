import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  compare: vi.fn(),
  rateLimit: vi.fn(),
  trustedClientIp: vi.fn(),
  issueMobileTokenPair: vi.fn(),
  rotateMobileRefreshToken: vi.fn(),
  revokeMobileRefreshToken: vi.fn(),
  revokeAllUserMobileTokens: vi.fn(),
  requireLiveMe: vi.fn(),
}));

vi.mock("bcryptjs", () => ({ compare: mocks.compare }));
vi.mock("@/lib/db", () => ({
  db: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((mocks.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/request-security", () => ({ trustedClientIp: mocks.trustedClientIp }));
vi.mock("@/lib/mobile-auth", () => ({
  issueMobileTokenPair: mocks.issueMobileTokenPair,
  rotateMobileRefreshToken: mocks.rotateMobileRefreshToken,
  revokeMobileRefreshToken: mocks.revokeMobileRefreshToken,
  revokeAllUserMobileTokens: mocks.revokeAllUserMobileTokens,
}));
vi.mock("@/lib/me-guard", () => ({ requireLiveMe: mocks.requireLiveMe }));
vi.mock("@/lib/logger", () => ({ logError: vi.fn() }));

import { POST as postLogin } from "./login/route";
import { POST as postRefresh } from "./refresh/route";
import { POST as postLogout } from "./logout/route";

function jsonReq(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "user-agent": "ByteApp/1.0" },
    body: JSON.stringify(body),
  });
}

describe("/api/v1/auth/*", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockReturnValue(true);
    mocks.trustedClientIp.mockReturnValue("127.0.0.1");
  });

  it("POST /api/v1/auth/login issues tokens for verified active user and rejects wrong password", async () => {
    mocks.findUnique.mockResolvedValueOnce({
      id: "u1",
      email: "chef@byte.food",
      username: "chef",
      name: "Chef",
      role: "user",
      passwordHash: "$2a$hash",
      isActive: true,
      emailVerifiedAt: new Date("2026-01-01"),
      sessionVersion: 4,
    });
    mocks.compare.mockResolvedValueOnce(false);

    const bad = await postLogin(jsonReq("https://byte.food/api/v1/auth/login", { identifier: "chef", password: "wrong" }));
    expect(bad.status).toBe(401);
    expect((await bad.json()).error).toBe("invalid_credentials");

    mocks.findUnique.mockResolvedValueOnce({
      id: "u1",
      email: "chef@byte.food",
      username: "chef",
      name: "Chef",
      role: "user",
      passwordHash: "$2a$hash",
      isActive: true,
      emailVerifiedAt: new Date("2026-01-01"),
      sessionVersion: 4,
    });
    mocks.compare.mockResolvedValueOnce(true);
    mocks.issueMobileTokenPair.mockResolvedValueOnce({
      accessToken: "jwt-1",
      tokenType: "Bearer",
      expiresIn: 900,
      refreshToken: "ref-1",
      refreshExpiresIn: 2592000,
    });

    const ok = await postLogin(jsonReq("https://byte.food/api/v1/auth/login", { identifier: "chef@byte.food", password: "secret", deviceName: "Android" }));
    const okBody = await ok.json();
    expect(ok.status).toBe(200);
    expect(okBody).toMatchObject({
      ok: true,
      apiVersion: "v1",
      data: { accessToken: "jwt-1", refreshToken: "ref-1", user: { id: "u1", username: "chef" } },
    });
  });

  it("POST /api/v1/auth/refresh rotates valid refresh tokens and returns 401 on reuse", async () => {
    mocks.rotateMobileRefreshToken.mockResolvedValueOnce({ ok: false, reason: "refresh_token_reused" });
    const reused = await postRefresh(jsonReq("https://byte.food/api/v1/auth/refresh", { refreshToken: "x".repeat(30) }));
    expect(reused.status).toBe(401);
    expect((await reused.json()).error).toBe("refresh_token_reused");

    mocks.rotateMobileRefreshToken.mockResolvedValueOnce({
      ok: true,
      tokens: { accessToken: "jwt-2", tokenType: "Bearer", expiresIn: 900, refreshToken: "ref-2", refreshExpiresIn: 2592000 },
      user: { id: "u1", email: "chef@byte.food", username: "chef", name: "Chef", role: "user" },
    });
    const ok = await postRefresh(jsonReq("https://byte.food/api/v1/auth/refresh", { refreshToken: "x".repeat(30) }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.accessToken).toBe("jwt-2");
  });

  it("POST /api/v1/auth/logout revokes one token or all devices when authenticated", async () => {
    mocks.revokeMobileRefreshToken.mockResolvedValueOnce(true);
    const single = await postLogout(jsonReq("https://byte.food/api/v1/auth/logout", { refreshToken: "x".repeat(30) }));
    expect(single.status).toBe(200);
    expect((await single.json()).data.scope).toBe("device");

    mocks.requireLiveMe.mockResolvedValueOnce({
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    });
    const unauthAll = await postLogout(jsonReq("https://byte.food/api/v1/auth/logout", { allDevices: true }));
    expect(unauthAll.status).toBe(401);

    mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u1", sver: 1 });
    mocks.revokeAllUserMobileTokens.mockResolvedValueOnce(3);
    const all = await postLogout(jsonReq("https://byte.food/api/v1/auth/logout", { allDevices: true }));
    expect(all.status).toBe(200);
    expect((await all.json()).data.scope).toBe("all_devices");
  });
});
