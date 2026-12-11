import { createHash } from "node:crypto";
import { compare } from "bcryptjs";
import { z } from "zod";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { readBoundedJson } from "@/lib/bounded-json";
import { db } from "@/lib/db";
import { logError } from "@/lib/logger";
import { issueMobileTokenPair } from "@/lib/mobile-auth";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp } from "@/lib/request-security";

export const dynamic = "force-dynamic";

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(200),
    password: z.string().min(1).max(200),
    deviceName: z.string().trim().max(120).optional(),
  })
  .strict();

/** POST /api/v1/auth/login — verify credentials and issue Bearer JWT + rotating refresh token. */
export async function POST(request: Request) {
  const body = await readBoundedJson(request, 8_000);
  if (!body.ok) {
    return v1Error(
      body.reason === "too_large" ? "payload_too_large" : "invalid_json",
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = loginSchema.safeParse(body.value);
  if (!parsed.success) {
    return v1Error("invalid_input", 400);
  }

  const identifier = parsed.data.identifier.toLowerCase();
  const ip = trustedClientIp(request.headers);
  const accountKey = createHash("sha256").update(identifier).digest("hex");
  if (
    (ip !== null && !(await rateLimitAsync(`login:ip:${ip}`, 30, 10 * 60_000))) ||
    !(await rateLimitAsync(`login:account:${accountKey}`, 10, 10 * 60_000))
  ) {
    return v1Error("rate_limited", 429);
  }

  try {
    const user = await (identifier.includes("@")
      ? db.user.findUnique({
          where: { email: identifier },
          select: {
            id: true,
            email: true,
            username: true,
            name: true,
            role: true,
            passwordHash: true,
            isActive: true,
            emailVerifiedAt: true,
            sessionVersion: true,
          },
        })
      : db.user.findUnique({
          where: { username: identifier },
          select: {
            id: true,
            email: true,
            username: true,
            name: true,
            role: true,
            passwordHash: true,
            isActive: true,
            emailVerifiedAt: true,
            sessionVersion: true,
          },
        }));

    if (!user?.passwordHash || !user.isActive || !user.emailVerifiedAt) {
      return v1Error("invalid_credentials", 401);
    }

    const ok = await compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      return v1Error("invalid_credentials", 401);
    }

    const tokens = await issueMobileTokenPair(
      { id: user.id, sessionVersion: user.sessionVersion },
      {
        deviceName: parsed.data.deviceName ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    );

    return v1Ok(
      {
        ...tokens,
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          name: user.name,
          role: user.role,
        },
      },
      { cache: "private" },
    );
  } catch (error) {
    logError("[api/v1/auth/login POST]", error);
    return v1Error("server_error", 500);
  }
}
