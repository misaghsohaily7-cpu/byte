import { z } from "zod";
import { accountCodeFor } from "@/lib/account-identity";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { readBoundedJson } from "@/lib/bounded-json";
import { logError } from "@/lib/logger";
import { issueMobileTokenPair } from "@/lib/mobile-auth";
import { rateLimitAsync } from "@/lib/rate-limit";
import { resolveSmsSignIn } from "@/lib/repositories/sms-accounts";
import { trustedClientIp } from "@/lib/request-security";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { verifySmsOtpChallenge } from "@/lib/sms/otp";
import { normalizeIranMobile } from "@/lib/sms/phone";

export const dynamic = "force-dynamic";

const verifySchema = z
  .object({
    phone: z.string().trim().min(7).max(24),
    code: z.string().trim().min(6).max(12),
    challengeToken: z.string().trim().min(20).max(2000),
    name: z.string().trim().max(40).optional(),
    ref: z.string().trim().max(32).optional(),
    deviceName: z.string().trim().max(120).optional(),
  })
  .strict();

/** POST /api/v1/auth/sms/verify — verify OTP and mint mobile JWT + rotating refresh token. */
export async function POST(request: Request) {
  const config = await getSmsAuthConfig();
  if (!config.enabled) {
    return v1Error("sms_disabled", 503);
  }

  const body = await readBoundedJson(request, 8192);
  if (!body.ok) {
    return v1Error(
      body.reason === "too_large" ? "payload_too_large" : "invalid_json",
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = verifySchema.safeParse(body.value);
  if (!parsed.success) {
    return v1Error("invalid_input", 400);
  }

  const phone = normalizeIranMobile(parsed.data.phone);
  if (!phone) {
    return v1Error("invalid_phone", 400);
  }

  const ip = trustedClientIp(request.headers);
  if (
    (ip !== null && !(await rateLimitAsync(`sms-login:ip:${ip}`, 30, 10 * 60_000))) ||
    !(await rateLimitAsync(`sms-login:phone:${phone}`, 10, 10 * 60_000))
  ) {
    return v1Error("rate_limited", 429);
  }

  try {
    const verified = await verifySmsOtpChallenge({
      phone,
      code: parsed.data.code,
      challengeToken: parsed.data.challengeToken,
    });
    if (!verified.ok) {
      return v1Error(verified.reason, verified.reason === "service_unavailable" ? 503 : 401);
    }

    const user = await resolveSmsSignIn({
      phone: verified.phone,
      name: parsed.data.name ?? null,
      ref: parsed.data.ref ?? null,
    });
    if (!user || !user.isActive || user.role === "admin") {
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
          accountCode: accountCodeFor({ userId: user.id, role: user.role }),
          email: user.email,
          username: user.username,
          name: user.name,
          role: user.role,
        },
      },
      { cache: "private" },
    );
  } catch (error) {
    logError("[api/v1/auth/sms/verify POST]", error);
    return v1Error("server_error", 500);
  }
}
