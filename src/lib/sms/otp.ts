import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { isRedisConfigured, redisCommand, redisPipeline } from "@/lib/redis";
import type { SmsAuthConfig } from "@/lib/sms/config";
import { formatLocalIranPhone, normalizeIranMobile, toAsciiDigits } from "@/lib/sms/phone";
import { assertSafeOutboundUrl } from "@/lib/ssrf-guard";

const MAX_STATE_ENTRIES = 5_000;
const MAX_VERIFY_ATTEMPTS = 5;
const STATE_GLOBAL_KEY = "__byteSmsOtpState";

type SmsOtpRuntimeState = {
  cooldownByPhone: Map<string, number>;
  attemptsByJti: Map<string, { count: number; expiresAt: number }>;
  consumedJtis: Map<string, number>;
};

function getOtpState(): SmsOtpRuntimeState {
  const g = globalThis as Record<string, unknown>;
  const existing = g[STATE_GLOBAL_KEY] as SmsOtpRuntimeState | undefined;
  if (
    existing &&
    existing.cooldownByPhone instanceof Map &&
    existing.attemptsByJti instanceof Map &&
    existing.consumedJtis instanceof Map
  ) {
    return existing;
  }
  const created: SmsOtpRuntimeState = {
    cooldownByPhone: new Map(),
    attemptsByJti: new Map(),
    consumedJtis: new Map(),
  };
  g[STATE_GLOBAL_KEY] = created;
  return created;
}

function pruneMapByExpiry<V>(
  map: Map<string, V>,
  getExpiry: (value: V) => number,
  now: number,
) {
  if (map.size < MAX_STATE_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (getExpiry(v) <= now) map.delete(k);
  }
  while (map.size >= MAX_STATE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function smsOtpSecret(): Uint8Array {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET is required in production");
  }
  return new TextEncoder().encode(secret ?? "byte-dev-secret");
}

function computeCodeHmac(phone: string, jti: string, code: string): string {
  return createHmac("sha256", smsOtpSecret())
    .update(`${phone}:${jti}:${code}`)
    .digest("hex");
}

export type CreateChallengeResult =
  | {
      ok: true;
      code: string;
      jti: string;
      challengeToken: string;
      expiresInSeconds: number;
      cooldownSeconds: number;
    }
  | { ok: false; reason: "cooldown_active"; retryAfterSeconds: number }
  | { ok: false; reason: "service_unavailable" };

export async function createSmsOtpChallenge(
  rawPhone: string,
  config: SmsAuthConfig,
): Promise<CreateChallengeResult> {
  const phone = normalizeIranMobile(rawPhone);
  if (!phone) {
    throw new Error("invalid_phone");
  }

  const state = getOtpState();
  const now = Date.now();
  const blockedUntil = state.cooldownByPhone.get(phone) ?? 0;
  if (blockedUntil > now) {
    return {
      ok: false,
      reason: "cooldown_active",
      retryAfterSeconds: Math.max(1, Math.ceil((blockedUntil - now) / 1000)),
    };
  }

  if (isRedisConfigured()) {
    const cdKey = `sms:cd:${phone}`;
    const setRes = await redisCommand<string>([
      "SET",
      cdKey,
      "1",
      "EX",
      config.resendCooldownSeconds,
      "NX",
    ]);
    if (setRes !== "OK") {
      const ttl = await redisCommand<number>(["TTL", cdKey]);
      if (typeof ttl === "number" && ttl > 0) {
        return {
          ok: false,
          reason: "cooldown_active",
          retryAfterSeconds: ttl,
        };
      }
      // Fail closed when Redis is configured but unreachable/errored.
      return { ok: false, reason: "service_unavailable" };
    }
  }

  pruneMapByExpiry(state.cooldownByPhone, (v) => v, now);
  state.cooldownByPhone.set(phone, now + config.resendCooldownSeconds * 1000);

  const code = String(randomInt(100_000, 1_000_000));
  const jti = randomUUID();
  const codeHash = computeCodeHmac(phone, jti, code);
  const expiresInSeconds = config.otpTtlSeconds;

  const challengeToken = await new SignJWT({
    purpose: "sms-otp",
    phone,
    jti,
    codeHash,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(smsOtpSecret());

  return {
    ok: true,
    code,
    jti,
    challengeToken,
    expiresInSeconds,
    cooldownSeconds: config.resendCooldownSeconds,
  };
}

export type VerifyChallengeResult =
  | { ok: true; phone: string }
  | {
      ok: false;
      reason:
        | "invalid_input"
        | "expired_or_invalid"
        | "too_many_attempts"
        | "invalid_code"
        | "service_unavailable";
    };

export async function verifySmsOtpChallenge(input: {
  phone: string;
  code: string;
  challengeToken: string;
}): Promise<VerifyChallengeResult> {
  const phone = normalizeIranMobile(input.phone);
  const code = toAsciiDigits(input.code).replace(/\D/g, "");
  if (!phone || !/^\d{6}$/.test(code) || !input.challengeToken) {
    return { ok: false, reason: "invalid_input" };
  }

  let payloadPhone = "";
  let jti = "";
  let codeHash = "";
  let expMs = Date.now() + 180_000;

  try {
    const verified = await jwtVerify(input.challengeToken, smsOtpSecret(), {
      algorithms: ["HS256"],
    });
    if (verified.payload.purpose !== "sms-otp") {
      return { ok: false, reason: "expired_or_invalid" };
    }
    payloadPhone = String(verified.payload.phone ?? "");
    jti = String(verified.payload.jti ?? "");
    codeHash = String(verified.payload.codeHash ?? "");
    if (typeof verified.payload.exp === "number") {
      expMs = verified.payload.exp * 1000;
    }
  } catch {
    return { ok: false, reason: "expired_or_invalid" };
  }

  if (!jti || !codeHash || payloadPhone !== phone) {
    return { ok: false, reason: "expired_or_invalid" };
  }

  const state = getOtpState();
  const now = Date.now();
  const remainingSec = Math.max(5, Math.ceil((expMs - now) / 1000));
  const consumedUntil = state.consumedJtis.get(jti);
  if (consumedUntil && consumedUntil > now) {
    return { ok: false, reason: "expired_or_invalid" };
  }

  const attempts = state.attemptsByJti.get(jti);
  if (attempts && attempts.expiresAt > now && attempts.count >= MAX_VERIFY_ATTEMPTS) {
    return { ok: false, reason: "too_many_attempts" };
  }

  const useRedis = isRedisConfigured();
  if (useRedis) {
    // Atomically check single-use marker and increment attempt count BEFORE evaluating
    // the attempt cap so concurrent requests cannot race past MAX_VERIFY_ATTEMPTS.
    const pipe = await redisPipeline([
      ["EXISTS", `sms:used:${jti}`],
      ["INCR", `sms:att:${jti}`],
      ["EXPIRE", `sms:att:${jti}`, remainingSec],
    ]);
    if (!pipe || pipe.length < 3 || pipe.some((item) => item?.error)) {
      return { ok: false, reason: "service_unavailable" };
    }
    const consumedFlag = Number(pipe[0]?.result);
    if (consumedFlag === 1) {
      return { ok: false, reason: "expired_or_invalid" };
    }
    const attemptCount = Number(pipe[1]?.result);
    if (!Number.isFinite(attemptCount)) {
      return { ok: false, reason: "service_unavailable" };
    }
    if (attemptCount > MAX_VERIFY_ATTEMPTS) {
      return { ok: false, reason: "too_many_attempts" };
    }
  }

  const expectedHex = computeCodeHmac(phone, jti, code);
  const actualBuf = Buffer.from(codeHash, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const matches =
    actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf);

  if (!matches) {
    pruneMapByExpiry(state.attemptsByJti, (v) => v.expiresAt, now);
    const nextCount = (attempts && attempts.expiresAt > now ? attempts.count : 0) + 1;
    state.attemptsByJti.set(jti, { count: nextCount, expiresAt: expMs });
    return { ok: false, reason: "invalid_code" };
  }

  if (useRedis) {
    const claimed = await redisCommand<string>([
      "SET",
      `sms:used:${jti}`,
      "1",
      "EX",
      remainingSec,
      "NX",
    ]);
    if (claimed !== "OK") {
      const alreadyUsed = await redisCommand<number>(["EXISTS", `sms:used:${jti}`]);
      if (alreadyUsed === 1) {
        return { ok: false, reason: "expired_or_invalid" };
      }
      // Fail closed when Redis cannot confirm single-use replay lock.
      return { ok: false, reason: "service_unavailable" };
    }
  }

  pruneMapByExpiry(state.consumedJtis, (v) => v, now);
  state.consumedJtis.set(jti, expMs);
  state.attemptsByJti.delete(jti);
  return { ok: true, phone };
}

export type DispatchSmsResult =
  | { ok: true; devCode?: string }
  | { ok: false; error: "sms_provider_not_configured" | "sms_dispatch_failed" };

export async function dispatchSmsOtp(
  config: SmsAuthConfig,
  phone: string,
  code: string,
): Promise<DispatchSmsResult> {
  if (config.provider === "dev_local") {
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "sms_provider_not_configured" };
    }
    return { ok: true, devCode: code };
  }

  const apiKey = process.env.SMS_API_KEY?.trim() ?? "";
  const localPhone = formatLocalIranPhone(phone);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    if (config.provider === "kavenegar") {
      if (!apiKey) return { ok: false, error: "sms_provider_not_configured" };
      const body = new URLSearchParams({
        receptor: localPhone,
        token: code,
        template: config.templateName || "byte-otp",
      });
      const res = await fetch(
        `https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
          signal: controller.signal,
        },
      );
      return res.ok ? { ok: true } : { ok: false, error: "sms_dispatch_failed" };
    }

    if (config.provider === "sms_ir") {
      if (!apiKey) return { ok: false, error: "sms_provider_not_configured" };
      const res = await fetch("https://api.sms.ir/v1/send/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          mobile: localPhone,
          templateId: Number(config.templateName) || 100000,
          parameters: [{ name: "CODE", value: code }],
        }),
        signal: controller.signal,
      });
      return res.ok ? { ok: true } : { ok: false, error: "sms_dispatch_failed" };
    }

    if (config.provider === "melipayamak") {
      if (!apiKey) return { ok: false, error: "sms_provider_not_configured" };
      const res = await fetch(
        `https://console.melipayamak.com/api/send/shared/${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bodyId: Number(config.templateName) || 0,
            to: localPhone,
            args: [code],
          }),
          signal: controller.signal,
        },
      );
      return res.ok ? { ok: true } : { ok: false, error: "sms_dispatch_failed" };
    }

    if (config.provider === "custom_webhook") {
      const safeTarget = await assertSafeOutboundUrl(config.customWebhookUrl);
      if (!safeTarget.ok) {
        return { ok: false, error: "sms_provider_not_configured" };
      }
      const res = await fetch(safeTarget.url.toString(), {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          phone,
          localPhone,
          code,
          ttlSeconds: config.otpTtlSeconds,
          sender: config.senderNumber || undefined,
          template: config.templateName,
          app: "BYTE",
        }),
        signal: controller.signal,
      });
      return res.ok ? { ok: true } : { ok: false, error: "sms_dispatch_failed" };
    }

    return { ok: false, error: "sms_provider_not_configured" };
  } catch (error) {
    console.error("[sms/dispatchSmsOtp]", error);
    return { ok: false, error: "sms_dispatch_failed" };
  } finally {
    clearTimeout(timer);
  }
}

export function resetSmsOtpStateForTests() {
  const g = globalThis as Record<string, unknown>;
  delete g[STATE_GLOBAL_KEY];
}
