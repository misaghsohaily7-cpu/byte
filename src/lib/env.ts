import { z } from "zod";

/**
 * BYTE Environment Validation
 * Fail-fast on startup if required env vars are missing or invalid.
 */

const emptyToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    schema,
  );

const optionalNonEmptyString = emptyToUndefined(z.string().min(1).optional());
const optionalUrl = (message: string) =>
  emptyToUndefined(z.string().url(message).optional());

export const envSchema = z.object({
  // Database
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().optional(),
  BYTE_DB_CONNECTION_LIMIT: emptyToUndefined(
    z.coerce.number().int().min(1).max(100).optional(),
  ),

  // NextAuth
  NEXTAUTH_SECRET: z
    .string()
    .min(32, "NEXTAUTH_SECRET must be at least 32 characters"),
  NEXTAUTH_URL: z.string().url("NEXTAUTH_URL must be a valid URL"),
  ANALYTICS_SALT: emptyToUndefined(
    z.string().min(32, "ANALYTICS_SALT must be at least 32 characters").optional(),
  ),

  // Payment
  PAYMENT_PROVIDER: z.enum(["mock", "zarinpal", "zibal"]).default("mock"),
  ZARINPAL_MERCHANT_ID: z.string().optional(),
  ZARINPAL_SANDBOX: z.enum(["true", "false"]).default("true"),
  ZIBAL_MERCHANT: optionalNonEmptyString,
  ZIBAL_SANDBOX: emptyToUndefined(z.enum(["true", "false"]).optional()),

  // Transactional Email
  BYTE_EMAIL_TRANSPORT: emptyToUndefined(
    z.enum(["console", "http", "resend"]).optional(),
  ),
  BYTE_EMAIL_ENDPOINT: optionalUrl("BYTE_EMAIL_ENDPOINT must be a valid URL"),
  BYTE_EMAIL_API_KEY: optionalNonEmptyString,
  BYTE_EMAIL_FROM: optionalNonEmptyString,
  RESEND_API_KEY: optionalNonEmptyString,

  // SMS
  SMS_API_KEY: optionalNonEmptyString,

  // Redis / Rate Limiting
  UPSTASH_REDIS_REST_URL: optionalUrl("UPSTASH_REDIS_REST_URL must be a valid URL"),
  UPSTASH_REDIS_REST_TOKEN: optionalNonEmptyString,

  // Media / Object Storage
  MEDIA_DRIVER: emptyToUndefined(z.enum(["local", "s3"]).optional()),
  S3_BUCKET: optionalNonEmptyString,
  S3_ENDPOINT: optionalUrl("S3_ENDPOINT must be a valid URL"),
  S3_PUBLIC_URL: optionalUrl("S3_PUBLIC_URL must be a valid URL"),
  S3_PUBLIC_BASE_URL: optionalUrl("S3_PUBLIC_BASE_URL must be a valid URL"),
  S3_ACCESS_KEY_ID: optionalNonEmptyString,
  S3_SECRET_ACCESS_KEY: optionalNonEmptyString,
  S3_REGION: optionalNonEmptyString,

  // Mobile & AI
  MOBILE_JWT_SECRET: optionalNonEmptyString,
  GEMINI_API_KEY: optionalNonEmptyString,
  OPENAI_API_KEY: optionalNonEmptyString,

  // Internal Jobs, Proxy & Admin Security
  BYTE_RECONCILE_SECRET: optionalNonEmptyString,
  BYTE_INVENTORY_SECRET: optionalNonEmptyString,
  BYTE_TRUSTED_PROXY_HOPS: emptyToUndefined(
    z.coerce.number().int().min(0).max(8).optional(),
  ),
  ADMIN_MFA_RECOVERY_TOKEN: optionalNonEmptyString,

  // Optional vars
  ADMIN_EMAILS: z.string().optional(),
  NEXT_PUBLIC_GOOGLE_ENABLED: z.enum(["true", "false"]).optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  REVALIDATE_SECRET: z.string().optional(),
  ADMIN_SETUP_TOKEN: z.string().optional(),

  // Node
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    console.error(
      "❌ Invalid environment variables:",
      JSON.stringify(parsed.error.flatten().fieldErrors, null, 2)
    );
    throw new Error(
      "Invalid environment variables. Check the console output above."
    );
  }

  // If Google OAuth is enabled, credentials must exist
  if (parsed.data.NEXT_PUBLIC_GOOGLE_ENABLED === "true") {
    if (!parsed.data.GOOGLE_CLIENT_ID || !parsed.data.GOOGLE_CLIENT_SECRET) {
      throw new Error(
        "NEXT_PUBLIC_GOOGLE_ENABLED=true but GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are missing"
      );
    }
  }

  // Fail-fast feature-gated checks only when explicitly selected
  if (parsed.data.MEDIA_DRIVER === "s3") {
    const missing = (["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const).filter(
      (key) => !parsed.data[key],
    );
    if (missing.length > 0) {
      throw new Error(`MEDIA_DRIVER=s3 requires ${missing.join(", ")}`);
    }
  }

  if (parsed.data.BYTE_EMAIL_TRANSPORT === "http") {
    if (!parsed.data.BYTE_EMAIL_ENDPOINT || !parsed.data.BYTE_EMAIL_API_KEY) {
      throw new Error(
        "BYTE_EMAIL_TRANSPORT=http requires BYTE_EMAIL_ENDPOINT and BYTE_EMAIL_API_KEY"
      );
    }
  }

  if (parsed.data.BYTE_EMAIL_TRANSPORT === "resend") {
    if (!parsed.data.RESEND_API_KEY) {
      throw new Error("BYTE_EMAIL_TRANSPORT=resend requires RESEND_API_KEY");
    }
  }

  // Analytics salt is runtime-only: it is read by the tracking API, not by static pages.
  // Never crash SSR module initialization on startup if missing; analytics tracking
  // already skips anonymous IP hashing safely when ANALYTICS_SALT is unset.
  const isNextProductionBuild = source.NEXT_PHASE === "phase-production-build";
  if (parsed.data.NODE_ENV === "production" && !parsed.data.ANALYTICS_SALT && !isNextProductionBuild) {
    console.warn(
      "[env] ANALYTICS_SALT is not set in production; anonymous analytics IP hashing will be disabled until ANALYTICS_SALT is configured.",
    );
  }

  return parsed.data;
}

export const env = validateEnv();
