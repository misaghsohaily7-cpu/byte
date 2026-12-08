import { SignJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  seq: 0,
  authHeader: null as string | null,
  session: null as null | { user?: { id?: string; sver?: number } },
  liveUser: null as null | { id: string; role: string; sessionVersion: number },
  subscription: null as null | { id: string; plan: { accessLevel: string }; periods: unknown[]; entitlementSnapshot: unknown },
  mobileTokenRows: new Map<string, {
    id: string;
    userId: string;
    tokenHash: string;
    familyId: string;
    deviceName: string | null;
    userAgent: string | null;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedById: string | null;
    lastUsedAt: Date | null;
    user: {
      id: string;
      email: string;
      username: string | null;
      name: string | null;
      role: string;
      isActive: boolean;
      emailVerifiedAt: Date | null;
      sessionVersion: number;
    };
  }>(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => ({
    get: (name: string) => (name.toLowerCase() === "authorization" ? state.authHeader : null),
  })),
}));

vi.mock("next-auth", () => ({
  getServerSession: vi.fn(async () => state.session),
}));

vi.mock("@/lib/auth", () => ({ authOptions: {} }));

vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: vi.fn(async () => state.liveUser),
  isAdminRole: (role: string) => role === "admin",
  sessionVersionMatches: (version: number | undefined, live: typeof state.liveUser) =>
    live !== null && (version ?? 0) === live.sessionVersion,
}));

vi.mock("@/lib/repositories/payments", () => ({
  findActiveSubscription: vi.fn(async () => state.subscription),
}));

vi.mock("@/lib/club-policy", () => ({
  createClubEntitlementSnapshot: (_p: unknown, accessLevel: string) => ({ accessLevel, schemaVersion: 1 }),
  createInitialClubPolicy: () => ({}),
}));

const dbMock = vi.hoisted(() => {
  const mock = {
    mobileRefreshToken: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `mrt-${++state.seq}`;
        const row = {
          id,
          userId: String(data.userId),
          tokenHash: String(data.tokenHash),
          familyId: String(data.familyId),
          deviceName: (data.deviceName as string | null) ?? null,
          userAgent: (data.userAgent as string | null) ?? null,
          expiresAt: data.expiresAt as Date,
          revokedAt: null,
          replacedById: null,
          lastUsedAt: null,
          user: {
            id: String(data.userId),
            email: "mob@byte.food",
            username: "mob",
            name: "Mobile User",
            role: "user",
            isActive: true,
            emailVerifiedAt: new Date("2026-01-01"),
            sessionVersion: state.liveUser?.sessionVersion ?? 0,
          },
        };
        state.mobileTokenRows.set(row.tokenHash, row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const row = state.mobileTokenRows.get(where.tokenHash);
        return row ? { ...row } : null;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        for (const row of state.mobileTokenRows.values()) {
          if (row.id === where.id) Object.assign(row, data);
        }
        return null;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id?: string; familyId?: string; userId?: string; revokedAt: null }; data: { revokedAt: Date; lastUsedAt?: Date } }) => {
        let count = 0;
        for (const row of state.mobileTokenRows.values()) {
          if (row.revokedAt !== null) continue;
          if (where.id !== undefined && row.id !== where.id) continue;
          if (where.familyId !== undefined && row.familyId !== where.familyId) continue;
          if (where.userId !== undefined && row.userId !== where.userId) continue;
          row.revokedAt = data.revokedAt;
          if (data.lastUsedAt !== undefined) row.lastUsedAt = data.lastUsedAt;
          count += 1;
        }
        return { count };
      }),
    },
    $transaction: (() => {
      let txChain = Promise.resolve();
      return vi.fn(async (fn: (tx: unknown) => unknown) => {
        const prev = txChain;
        let release!: () => void;
        txChain = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prev;
        try {
          return await fn(mock);
        } finally {
          release();
        }
      });
    })(),
  };
  return mock;
});

vi.mock("@/lib/db", () => ({ db: dbMock }));

import { requireLiveMe } from "@/lib/me-guard";
import { resolveViewer } from "@/lib/membership";
import {
  issueMobileTokenPair,
  rotateMobileRefreshToken,
  signMobileAccessToken,
  verifyMobileAccessToken,
} from "@/lib/mobile-auth";

describe("mobile Bearer JWT + refresh rotation + dual auth", () => {
  beforeEach(() => {
    state.authHeader = null;
    state.session = null;
    state.liveUser = { id: "u-mob", role: "user", sessionVersion: 2 };
    state.subscription = null;
    state.mobileTokenRows.clear();
  });

  it("signs and verifies mobile access tokens and rejects wrong-purpose/tampered JWTs", async () => {
    const { accessToken } = await signMobileAccessToken({ id: "u-mob", sessionVersion: 2 });
    await expect(verifyMobileAccessToken(accessToken)).resolves.toEqual({
      ok: true,
      userId: "u-mob",
      sver: 2,
    });

    await expect(verifyMobileAccessToken(`${accessToken}tamper`)).resolves.toEqual({
      ok: false,
      reason: "invalid_token",
    });

    const resetJwt = await new SignJWT({ purpose: "password-reset", jti: "j1" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("u-mob")
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(process.env.NEXTAUTH_SECRET ?? "byte-dev-secret"));
    await expect(verifyMobileAccessToken(resetJwt)).resolves.toEqual({
      ok: false,
      reason: "invalid_token",
    });
  });

  it("rotates refresh tokens once and revokes entire family on replay", async () => {
    const pair1 = await issueMobileTokenPair({ id: "u-mob", sessionVersion: 2 }, { deviceName: "iPhone" });
    const rot1 = await rotateMobileRefreshToken(pair1.refreshToken);
    expect(rot1.ok).toBe(true);
    if (!rot1.ok) return;
    expect(rot1.tokens.refreshToken).not.toBe(pair1.refreshToken);

    // Replay the already-used token -> must trigger refresh_token_reused AND revoke the replacement token!
    const replay = await rotateMobileRefreshToken(pair1.refreshToken);
    expect(replay).toEqual({ ok: false, reason: "refresh_token_reused" });

    // The legitimate replacement token from rot1 is now also dead.
    const afterReplay = await rotateMobileRefreshToken(rot1.tokens.refreshToken);
    expect(afterReplay).toEqual({ ok: false, reason: "refresh_token_reused" });
  });

  it("prevents TOCTOU double-minting when two refresh rotations race on the same token", async () => {
    const pair = await issueMobileTokenPair({ id: "u-mob", sessionVersion: 2 }, { deviceName: "Pixel" });
    const tokenRowsBefore = state.mobileTokenRows.size;

    // Both concurrent calls observe revokedAt === null on findUnique before either commits.
    const [r1, r2] = await Promise.all([
      rotateMobileRefreshToken(pair.refreshToken),
      rotateMobileRefreshToken(pair.refreshToken),
    ]);

    const successes = [r1, r2].filter((r) => r.ok);
    const failures = [r1, r2].filter((r) => !r.ok);
    expect(successes).toHaveLength(1);
    expect(failures).toEqual([{ ok: false, reason: "refresh_token_reused" }]);
    // Exactly one replacement token was minted (not two), and the replay revoked the whole family.
    expect(state.mobileTokenRows.size).toBe(tokenRowsBefore + 1);
    for (const row of state.mobileTokenRows.values()) {
      expect(row.revokedAt).toBeInstanceOf(Date);
    }
  });

  it("enforces Bearer auth in requireLiveMe without falling back to cookies on bad tokens", async () => {
    state.session = { user: { id: "cookie-user", sver: 0 } };
    state.authHeader = "Bearer invalid.jwt.token";

    const bad = await requireLiveMe();
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.res.status).toBe(401);

    const { accessToken } = await signMobileAccessToken({ id: "u-mob", sessionVersion: 2 });
    state.authHeader = `Bearer ${accessToken}`;
    await expect(requireLiveMe()).resolves.toEqual({ ok: true, userId: "u-mob", sver: 2 });

    // Bumping DB sessionVersion immediately invalidates the mobile Bearer token too.
    state.liveUser = { id: "u-mob", role: "user", sessionVersion: 3 };
    const stale = await requireLiveMe();
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.res.status).toBe(401);
  });

  it("resolves paid club membership via Bearer JWT in resolveViewer", async () => {
    const { accessToken } = await signMobileAccessToken({ id: "u-mob", sessionVersion: 2 });
    state.authHeader = `Bearer ${accessToken}`;
    state.subscription = {
      id: "sub-1",
      plan: { accessLevel: "pro" },
      periods: [{ entitlementSnapshot: { accessLevel: "pro", tools: [] } }],
      entitlementSnapshot: null,
    };

    const viewer = await resolveViewer();
    expect(viewer).toMatchObject({
      userId: "u-mob",
      accessLevel: "pro",
      unlocked: true,
      via: "member",
    });
  });
});
