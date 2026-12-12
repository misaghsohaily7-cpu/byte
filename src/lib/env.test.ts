import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL ??= "postgresql://localhost:5432/byte_test";
  process.env.NEXTAUTH_SECRET ??= "a".repeat(32);
  process.env.NEXTAUTH_URL ??= "http://localhost:3000";
});

import { validateEnv } from "./env";

const BASE_ENV: Record<string, string | undefined> = {
  DATABASE_URL: "postgresql://localhost:5432/byte_test",
  NEXTAUTH_SECRET: "0123456789abcdef0123456789abcdef",
  NEXTAUTH_URL: "http://localhost:3000",
  NODE_ENV: "test",
};

describe("env validation", () => {
  it("passes cleanly with minimal required dev/test env and no optional vars", () => {
    const parsed = validateEnv({ ...BASE_ENV });
    expect(parsed.DATABASE_URL).toBe(BASE_ENV.DATABASE_URL);
    expect(parsed.PAYMENT_PROVIDER).toBe("mock");
    expect(parsed.MEDIA_DRIVER).toBeUndefined();
    expect(parsed.BYTE_EMAIL_TRANSPORT).toBeUndefined();
  });

  it("treats empty string optional vars as undefined", () => {
    const parsed = validateEnv({
      ...BASE_ENV,
      BYTE_EMAIL_TRANSPORT: "",
      BYTE_EMAIL_ENDPOINT: "   ",
      MEDIA_DRIVER: "",
      S3_ENDPOINT: "",
      S3_PUBLIC_URL: "",
      UPSTASH_REDIS_REST_URL: "",
      BYTE_TRUSTED_PROXY_HOPS: "",
      BYTE_DB_CONNECTION_LIMIT: "",
      ANALYTICS_SALT: "",
    });
    expect(parsed.BYTE_EMAIL_TRANSPORT).toBeUndefined();
    expect(parsed.MEDIA_DRIVER).toBeUndefined();
    expect(parsed.BYTE_TRUSTED_PROXY_HOPS).toBeUndefined();
    expect(parsed.BYTE_DB_CONNECTION_LIMIT).toBeUndefined();
  });

  it("validates all optional runtime env vars when provided", () => {
    const parsed = validateEnv({
      ...BASE_ENV,
      BYTE_EMAIL_TRANSPORT: "resend",
      BYTE_EMAIL_FROM: "BYTE <no-reply@byte.food>",
      RESEND_API_KEY: "re_live_123456",
      SMS_API_KEY: "sms-key-123",
      UPSTASH_REDIS_REST_URL: "https://redis.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "upstash-token",
      MEDIA_DRIVER: "s3",
      S3_BUCKET: "byte-media",
      S3_ENDPOINT: "https://s3.ir-thr-at1.arvanstorage.ir",
      S3_PUBLIC_URL: "https://cdn.byte.food",
      S3_ACCESS_KEY_ID: "ak-123",
      S3_SECRET_ACCESS_KEY: "sk-456",
      S3_REGION: "ir-thr-at1",
      MOBILE_JWT_SECRET: "mobile-jwt-secret",
      GEMINI_API_KEY: "gemini-key",
      OPENAI_API_KEY: "openai-key",
      BYTE_RECONCILE_SECRET: "reconcile-secret",
      BYTE_INVENTORY_SECRET: "inventory-secret",
      BYTE_TRUSTED_PROXY_HOPS: "2",
      BYTE_DB_CONNECTION_LIMIT: "10",
      ADMIN_MFA_RECOVERY_TOKEN: "mfa-recovery-token",
    });

    expect(parsed.BYTE_EMAIL_TRANSPORT).toBe("resend");
    expect(parsed.MEDIA_DRIVER).toBe("s3");
    expect(parsed.BYTE_TRUSTED_PROXY_HOPS).toBe(2);
    expect(parsed.BYTE_DB_CONNECTION_LIMIT).toBe(10);
    expect(parsed.S3_PUBLIC_URL).toBe("https://cdn.byte.food");
    expect(parsed.ADMIN_MFA_RECOVERY_TOKEN).toBe("mfa-recovery-token");
  });

  it("fails fast when MEDIA_DRIVER=s3 is missing required S3 credentials", () => {
    expect(() =>
      validateEnv({
        ...BASE_ENV,
        MEDIA_DRIVER: "s3",
      }),
    ).toThrow("MEDIA_DRIVER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY");

    expect(() =>
      validateEnv({
        ...BASE_ENV,
        MEDIA_DRIVER: "s3",
        S3_BUCKET: "byte-media",
        S3_ACCESS_KEY_ID: "ak-123",
      }),
    ).toThrow("MEDIA_DRIVER=s3 requires S3_SECRET_ACCESS_KEY");

    expect(
      validateEnv({
        ...BASE_ENV,
        MEDIA_DRIVER: "s3",
        S3_BUCKET: "byte-media",
        S3_ACCESS_KEY_ID: "ak-123",
        S3_SECRET_ACCESS_KEY: "sk-456",
      }).MEDIA_DRIVER,
    ).toBe("s3");
  });

  it("fails fast when BYTE_EMAIL_TRANSPORT=http or resend misses required credentials", () => {
    expect(() =>
      validateEnv({
        ...BASE_ENV,
        BYTE_EMAIL_TRANSPORT: "http",
        BYTE_EMAIL_ENDPOINT: "https://mail.byte.food/send",
      }),
    ).toThrow("BYTE_EMAIL_TRANSPORT=http requires BYTE_EMAIL_ENDPOINT and BYTE_EMAIL_API_KEY");

    expect(
      validateEnv({
        ...BASE_ENV,
        BYTE_EMAIL_TRANSPORT: "http",
        BYTE_EMAIL_ENDPOINT: "https://mail.byte.food/send",
        BYTE_EMAIL_API_KEY: "mail-secret",
      }).BYTE_EMAIL_TRANSPORT,
    ).toBe("http");

    expect(() =>
      validateEnv({
        ...BASE_ENV,
        BYTE_EMAIL_TRANSPORT: "resend",
      }),
    ).toThrow("BYTE_EMAIL_TRANSPORT=resend requires RESEND_API_KEY");

    expect(
      validateEnv({
        ...BASE_ENV,
        BYTE_EMAIL_TRANSPORT: "console",
      }).BYTE_EMAIL_TRANSPORT,
    ).toBe("console");
  });

  it("rejects invalid enum values and malformed URLs", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() =>
        validateEnv({
          ...BASE_ENV,
          BYTE_EMAIL_TRANSPORT: "smtp",
        }),
      ).toThrow("Invalid environment variables");

      expect(() =>
        validateEnv({
          ...BASE_ENV,
          MEDIA_DRIVER: "gcs",
        }),
      ).toThrow("Invalid environment variables");

      expect(() =>
        validateEnv({
          ...BASE_ENV,
          S3_PUBLIC_URL: "not-a-url",
        }),
      ).toThrow("Invalid environment variables");
    } finally {
      spy.mockRestore();
    }
  });

  it("warns instead of crashing when ANALYTICS_SALT is missing in production, while rejecting short salts", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(
        validateEnv({
          ...BASE_ENV,
          NODE_ENV: "production",
        }).NODE_ENV,
      ).toBe("production");
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("ANALYTICS_SALT is not set in production"),
      );

      warnSpy.mockClear();
      expect(
        validateEnv({
          ...BASE_ENV,
          NODE_ENV: "production",
          NEXT_PHASE: "phase-production-build",
        }).NODE_ENV,
      ).toBe("production");
      expect(warnSpy).not.toHaveBeenCalled();

      expect(() =>
        validateEnv({
          ...BASE_ENV,
          NODE_ENV: "production",
          ANALYTICS_SALT: "too-short",
        }),
      ).toThrow("Invalid environment variables");
    } finally {
      warnSpy.mockRestore();
      errSpy.mockRestore();
    }
  });
});
