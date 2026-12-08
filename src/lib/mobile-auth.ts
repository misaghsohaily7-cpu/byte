import { createHash, randomBytes, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { db } from "@/lib/db";

export const ACCESS_TOKEN_TTL_SEC = 15 * 60;
export const REFRESH_TOKEN_TTL_SEC = 30 * 24 * 60 * 60;
const MOBILE_JWT_PURPOSE = "mobile-access";

function mobileJwtSecret(): Uint8Array {
  const secret = process.env.MOBILE_JWT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("MOBILE_JWT_SECRET or NEXTAUTH_SECRET is required in production");
  }
  return new TextEncoder().encode(secret ?? "byte-dev-secret");
}

export function extractBearerToken(headerValue: string | null | undefined): string | null {
  if (!headerValue) return null;
  const match = headerValue.trim().match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export async function readBearerFromNextHeaders(): Promise<
  { present: false } | { present: true; token: string }
> {
  try {
    const hdrs = await headers();
    const token = extractBearerToken(hdrs.get("authorization"));
    return token ? { present: true, token } : { present: false };
  } catch {
    return { present: false };
  }
}

export function hashRefreshToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function generateRawRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export async function signMobileAccessToken(user: {
  id: string;
  sessionVersion: number;
}): Promise<{ accessToken: string; expiresIn: number }> {
  const accessToken = await new SignJWT({
    purpose: MOBILE_JWT_PURPOSE,
    sver: user.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SEC}s`)
    .sign(mobileJwtSecret());

  return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SEC };
}

export async function verifyMobileAccessToken(
  token: string,
): Promise<
  | { ok: true; userId: string; sver: number }
  | { ok: false; reason: "invalid_token" | "expired_token" }
> {
  try {
    const { payload } = await jwtVerify(token, mobileJwtSecret(), {
      algorithms: ["HS256"],
    });
    if (
      payload.purpose !== MOBILE_JWT_PURPOSE ||
      typeof payload.sub !== "string" ||
      !payload.sub.trim() ||
      typeof payload.sver !== "number" ||
      !Number.isInteger(payload.sver) ||
      payload.sver < 0
    ) {
      return { ok: false, reason: "invalid_token" };
    }
    return { ok: true, userId: payload.sub, sver: payload.sver };
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    return {
      ok: false,
      reason: code === "ERR_JWT_EXPIRED" ? "expired_token" : "invalid_token",
    };
  }
}

export type MobileTokenPair = {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
};

export async function issueMobileTokenPair(
  user: { id: string; sessionVersion: number },
  meta?: { deviceName?: string | null; userAgent?: string | null },
): Promise<MobileTokenPair> {
  const refreshToken = generateRawRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000);

  await db.mobileRefreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      familyId: randomUUID(),
      deviceName: meta?.deviceName?.slice(0, 120) ?? null,
      userAgent: meta?.userAgent?.slice(0, 256) ?? null,
      expiresAt,
    },
  });

  const { accessToken, expiresIn } = await signMobileAccessToken(user);
  return {
    accessToken,
    tokenType: "Bearer",
    expiresIn,
    refreshToken,
    refreshExpiresIn: REFRESH_TOKEN_TTL_SEC,
  };
}

export type MobileAuthUserSummary = {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  role: string;
};

export async function rotateMobileRefreshToken(
  rawRefreshToken: string,
  meta?: { userAgent?: string | null },
): Promise<
  | { ok: true; tokens: MobileTokenPair; user: MobileAuthUserSummary }
  | { ok: false; reason: "invalid_refresh_token" | "refresh_token_reused" | "session_expired" }
> {
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const existing = await db.mobileRefreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          name: true,
          role: true,
          isActive: true,
          emailVerifiedAt: true,
          sessionVersion: true,
        },
      },
    },
  });

  if (!existing) {
    return { ok: false, reason: "invalid_refresh_token" };
  }

  const now = new Date();
  if (existing.revokedAt !== null) {
    // Token replay detected: revoke the entire token family immediately.
    await db.mobileRefreshToken.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    return { ok: false, reason: "refresh_token_reused" };
  }

  if (existing.expiresAt <= now || !existing.user.isActive || !existing.user.emailVerifiedAt) {
    await db.mobileRefreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: now },
    });
    return { ok: false, reason: "session_expired" };
  }

  const nextRawRefreshToken = generateRawRefreshToken();
  const nextExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SEC * 1000);

  const rotated = await db.$transaction(async (tx) => {
    const claimed = await tx.mobileRefreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: now, lastUsedAt: now },
    });

    if (claimed.count !== 1) {
      await tx.mobileRefreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return false;
    }

    const created = await tx.mobileRefreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: hashRefreshToken(nextRawRefreshToken),
        familyId: existing.familyId,
        deviceName: existing.deviceName,
        userAgent: meta?.userAgent?.slice(0, 256) ?? existing.userAgent,
        expiresAt: nextExpiresAt,
      },
      select: { id: true },
    });

    await tx.mobileRefreshToken.update({
      where: { id: existing.id },
      data: {
        replacedById: created.id,
      },
    });

    return true;
  });

  if (!rotated) {
    return { ok: false, reason: "refresh_token_reused" };
  }

  const { accessToken, expiresIn } = await signMobileAccessToken({
    id: existing.user.id,
    sessionVersion: existing.user.sessionVersion,
  });

  return {
    ok: true,
    tokens: {
      accessToken,
      tokenType: "Bearer",
      expiresIn,
      refreshToken: nextRawRefreshToken,
      refreshExpiresIn: REFRESH_TOKEN_TTL_SEC,
    },
    user: {
      id: existing.user.id,
      email: existing.user.email,
      username: existing.user.username,
      name: existing.user.name,
      role: existing.user.role,
    },
  };
}

export async function revokeMobileRefreshToken(rawRefreshToken: string): Promise<boolean> {
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const existing = await db.mobileRefreshToken.findUnique({
    where: { tokenHash },
    select: { familyId: true },
  });
  if (!existing) return false;
  await db.mobileRefreshToken.updateMany({
    where: { familyId: existing.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return true;
}

export async function revokeAllUserMobileTokens(userId: string): Promise<number> {
  const result = await db.mobileRefreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count;
}
