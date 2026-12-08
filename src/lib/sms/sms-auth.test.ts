import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { smsAuthConfigSchema } from "@/lib/sms/config";
import {
  createSmsOtpChallenge,
  dispatchSmsOtp,
  resetSmsOtpStateForTests,
  verifySmsOtpChallenge,
} from "@/lib/sms/otp";
import { formatLocalIranPhone, maskIranPhone, normalizeIranMobile } from "@/lib/sms/phone";

describe("SMS OTP infrastructure", () => {
  beforeEach(() => {
    resetSmsOtpStateForTests();
  });

  it("normalizes Iranian mobile numbers across Persian/Arabic digits and prefixes", () => {
    expect(normalizeIranMobile("09123456789")).toBe("+989123456789");
    expect(normalizeIranMobile("۰۹۱۲-۳۴۵-۶۷۸۹")).toBe("+989123456789");
    expect(normalizeIranMobile("+98 912 345 6789")).toBe("+989123456789");
    expect(normalizeIranMobile("00989123456789")).toBe("+989123456789");
    expect(normalizeIranMobile("9123456789")).toBe("+989123456789");
    expect(normalizeIranMobile("02112345678")).toBeNull();
    expect(normalizeIranMobile("abc")).toBeNull();
    expect(formatLocalIranPhone("+989123456789")).toBe("09123456789");
    expect(maskIranPhone("+989123456789")).toBe("0912***6789");
  });

  it("validates smsAuthConfigSchema and rejects non-HTTPS webhooks", () => {
    const parsed = smsAuthConfigSchema.parse({});
    expect(parsed.enabled).toBe(true);
    expect(parsed.provider).toBe("dev_local");
    expect(parsed.otpTtlSeconds).toBe(180);

    expect(
      smsAuthConfigSchema.safeParse({
        customWebhookUrl: "http://insecure.example.com/hook",
      }).success,
    ).toBe(false);

    expect(
      smsAuthConfigSchema.safeParse({
        provider: "custom_webhook",
        customWebhookUrl: "https://sms.example.com/otp",
      }).success,
    ).toBe(true);
  });

  it("creates, dispatches, verifies once, rejects wrong codes and enforces cooldown", async () => {
    const config = smsAuthConfigSchema.parse({
      provider: "dev_local",
      otpTtlSeconds: 180,
      resendCooldownSeconds: 60,
    });

    const first = await createSmsOtpChallenge("09120001122", config);
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const dispatched = await dispatchSmsOtp(config, "+989120001122", first.code);
    expect(dispatched).toEqual({ ok: true, devCode: first.code });

    // Cooldown triggers immediately on a second request for the same phone
    const cooldownHit = await createSmsOtpChallenge("09120001122", config);
    expect(cooldownHit.ok).toBe(false);
    if (!cooldownHit.ok) {
      expect(cooldownHit.reason).toBe("cooldown_active");
      if (cooldownHit.reason === "cooldown_active") {
        expect(cooldownHit.retryAfterSeconds).toBeGreaterThan(0);
      }
    }

    // Wrong code fails cleanly
    const wrong = await verifySmsOtpChallenge({
      phone: "09120001122",
      code: "000000",
      challengeToken: first.challengeToken,
    });
    expect(wrong.ok).toBe(false);

    // Correct code formatted with Persian digits succeeds
    const persianCode = first.code.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
    const ok = await verifySmsOtpChallenge({
      phone: "۰۹۱۲۰۰۰۱۱۲۲",
      code: persianCode,
      challengeToken: first.challengeToken,
    });
    expect(ok).toEqual({ ok: true, phone: "+989120001122" });

    // Single-use replay is rejected
    const replay = await verifySmsOtpChallenge({
      phone: "+989120001122",
      code: first.code,
      challengeToken: first.challengeToken,
    });
    expect(replay.ok).toBe(false);
  });

  it("rejects SSRF webhook URLs in smsAuthConfigSchema", () => {
    for (const bad of [
      "https://localhost/otp",
      "https://127.0.0.1/otp",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.5/otp",
      "https://sms.internal/otp",
    ]) {
      expect(
        smsAuthConfigSchema.safeParse({ provider: "custom_webhook", customWebhookUrl: bad }).success,
        bad,
      ).toBe(false);
    }
  });

  describe("Redis fail-closed & atomic verification", () => {
    const prevUrl = process.env.REDIS_REST_URL;
    const prevToken = process.env.REDIS_REST_TOKEN;
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      if (prevUrl === undefined) delete process.env.REDIS_REST_URL;
      else process.env.REDIS_REST_URL = prevUrl;
      if (prevToken === undefined) delete process.env.REDIS_REST_TOKEN;
      else process.env.REDIS_REST_TOKEN = prevToken;
      globalThis.fetch = originalFetch;
    });

    it("fails closed when Redis errors during cooldown, attempt pipeline, or replay lock", async () => {
      process.env.REDIS_REST_URL = "https://redis.example.test";
      process.env.REDIS_REST_TOKEN = "test-token";

      const config = smsAuthConfigSchema.parse({
        provider: "dev_local",
        otpTtlSeconds: 180,
        resendCooldownSeconds: 60,
      });

      // 1. Redis unreachable on cooldown SET NX -> fail closed (service_unavailable)
      globalThis.fetch = vi.fn().mockRejectedValue(new Error("redis down")) as typeof fetch;
      const blocked = await createSmsOtpChallenge("09123334455", config);
      expect(blocked).toEqual({ ok: false, reason: "service_unavailable" });

      // 2. Redis succeeds for cooldown -> challenge created
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ result: "OK" }), { status: 200 }),
      ) as typeof fetch;
      const created = await createSmsOtpChallenge("09123334455", config);
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      // 3. Redis pipeline fails -> verify fails closed (service_unavailable)
      globalThis.fetch = vi.fn().mockRejectedValue(new Error("redis down")) as typeof fetch;
      const verifyUnavailable = await verifySmsOtpChallenge({
        phone: "09123334455",
        code: created.code,
        challengeToken: created.challengeToken,
      });
      expect(verifyUnavailable).toEqual({ ok: false, reason: "service_unavailable" });

      // 4. Redis atomic INCR returns > 5 -> too_many_attempts
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([{ result: 0 }, { result: 6 }, { result: 1 }]),
          { status: 200 },
        ),
      ) as typeof fetch;
      const tooMany = await verifySmsOtpChallenge({
        phone: "09123334455",
        code: created.code,
        challengeToken: created.challengeToken,
      });
      expect(tooMany).toEqual({ ok: false, reason: "too_many_attempts" });

      // 5. Redis atomic INCR <= 5, code matches, but replay lock SET NX fails -> service_unavailable
      let call = 0;
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        call += 1;
        if (call === 1) {
          return new Response(
            JSON.stringify([{ result: 0 }, { result: 1 }, { result: 1 }]),
            { status: 200 },
          );
        }
        return new Response("upstream error", { status: 500 });
      }) as typeof fetch;
      const lockFailed = await verifySmsOtpChallenge({
        phone: "09123334455",
        code: created.code,
        challengeToken: created.challengeToken,
      });
      expect(lockFailed).toEqual({ ok: false, reason: "service_unavailable" });
    });
  });
});
