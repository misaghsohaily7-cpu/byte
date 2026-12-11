import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { readJsonBodyBounded, trustedClientIp } from "@/lib/request-security";
import { getSmsAuthConfig } from "@/lib/sms/config";
import { createSmsOtpChallenge, dispatchSmsOtp } from "@/lib/sms/otp";
import { maskIranPhone, normalizeIranMobile } from "@/lib/sms/phone";

const requestSchema = z.object({
  phone: z.string().trim().min(7).max(24),
});

export async function POST(request: Request) {
  const config = await getSmsAuthConfig();
  if (!config.enabled) {
    return NextResponse.json({ error: "sms_disabled" }, { status: 503 });
  }

  const ip = trustedClientIp(request.headers);
  if (ip) {
    if (!(await rateLimitAsync(`sms-req:ip:${ip}`, 10, 10 * 60_000))) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
  } else if (!(await rateLimitAsync("sms-req:unattributed", 20, 10 * 60_000))) {
    // Fallback cap when no trusted proxy IP is available (prevents unattributed SMS bombing).
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const bounded = await readJsonBodyBounded(request, 4096);
  if (!bounded.ok) {
    return NextResponse.json({ error: "invalid_input" }, { status: bounded.status });
  }

  const parsed = requestSchema.safeParse(bounded.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
  }

  const phone = normalizeIranMobile(parsed.data.phone);
  if (!phone) {
    return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
  }

  if (!(await rateLimitAsync(`sms-req:phone:${phone}`, 4, 10 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const challenge = await createSmsOtpChallenge(phone, config);
  if (!challenge.ok) {
    if (challenge.reason === "service_unavailable") {
      return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
    }
    return NextResponse.json(
      { error: "cooldown_active", retryAfterSeconds: challenge.retryAfterSeconds },
      { status: 429 },
    );
  }

  const dispatch = await dispatchSmsOtp(config, phone, challenge.code);
  if (!dispatch.ok) {
    return NextResponse.json({ error: dispatch.error }, { status: 503 });
  }

  return NextResponse.json({
    ok: true,
    challengeToken: challenge.challengeToken,
    maskedPhone: maskIranPhone(phone),
    expiresInSeconds: challenge.expiresInSeconds,
    cooldownSeconds: challenge.cooldownSeconds,
    ...(dispatch.devCode ? { devCode: dispatch.devCode } : {}),
  });
}
