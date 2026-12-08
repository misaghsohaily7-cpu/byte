import { z } from "zod";
import { v1Error, v1Ok } from "@/lib/api/v1";
import { readBoundedJson } from "@/lib/bounded-json";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp } from "@/lib/request-security";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { createSmsOtpChallenge, dispatchSmsOtp } from "@/lib/sms/otp";
import { maskIranPhone, normalizeIranMobile } from "@/lib/sms/phone";

export const dynamic = "force-dynamic";

const requestSchema = z
  .object({
    phone: z.string().trim().min(7).max(24),
  })
  .strict();

/** POST /api/v1/auth/sms/request — send a mobile OTP challenge for mobile clients. */
export async function POST(request: Request) {
  const config = await getSmsAuthConfig();
  if (!config.enabled) {
    return v1Error("sms_disabled", 503);
  }

  const ip = trustedClientIp(request.headers);
  if (ip) {
    if (!(await rateLimitAsync(`sms-req:ip:${ip}`, 10, 10 * 60_000))) {
      return v1Error("rate_limited", 429);
    }
  } else if (!(await rateLimitAsync("sms-req:unattributed", 20, 10 * 60_000))) {
    // Fallback cap when no trusted proxy IP is available (prevents unattributed SMS bombing).
    return v1Error("rate_limited", 429);
  }

  const body = await readBoundedJson(request, 4096);
  if (!body.ok) {
    return v1Error(
      body.reason === "too_large" ? "payload_too_large" : "invalid_json",
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) {
    return v1Error("invalid_phone", 400);
  }

  const phone = normalizeIranMobile(parsed.data.phone);
  if (!phone) {
    return v1Error("invalid_phone", 400);
  }

  if (!(await rateLimitAsync(`sms-req:phone:${phone}`, 4, 10 * 60_000))) {
    return v1Error("rate_limited", 429);
  }

  const challenge = await createSmsOtpChallenge(phone, config);
  if (!challenge.ok) {
    if (challenge.reason === "service_unavailable") {
      return v1Error("service_unavailable", 503);
    }
    return v1Error("cooldown_active", 429);
  }

  const dispatch = await dispatchSmsOtp(config, phone, challenge.code);
  if (!dispatch.ok) {
    return v1Error(dispatch.error, 503);
  }

  return v1Ok(
    {
      challengeToken: challenge.challengeToken,
      maskedPhone: maskIranPhone(phone),
      expiresInSeconds: challenge.expiresInSeconds,
      cooldownSeconds: challenge.cooldownSeconds,
      ...(dispatch.devCode ? { devCode: dispatch.devCode } : {}),
    },
    { cache: "private" },
  );
}
