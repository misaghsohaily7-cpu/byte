import { z } from "zod";

/**
 * BYTE Environment Validation
 * Fail-fast on startup if required env vars are missing or invalid.
 */

const envSchema = z.object({
  // Database
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().optional(),

  // NextAuth
  NEXTAUTH_SECRET: z
    .string()
    .min(32, "NEXTAUTH_SECRET must be at least 32 characters"),
  NEXTAUTH_URL: z.string().url("NEXTAUTH_URL must be a valid URL"),
  ANALYTICS_SALT: z.string().min(32, "ANALYTICS_SALT must be at least 32 characters").optional(),

  // Payment
  PAYMENT_PROVIDER: z.enum(["mock", "zarinpal"]).default("mock"),
  ZARINPAL_MERCHANT_ID: z.string().optional(),
  ZARINPAL_SANDBOX: z.enum(["true", "false"]).default("true"),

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

function validateEnv(): Env {
  const parsed = envSchema.safeParse(process.env);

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

  // Analytics salt is runtime-only: it is read by the tracking API, not by static pages.
  // Keep production runtime fail-fast while allowing a release build before the
  // final host injects its runtime secrets.
  const isNextProductionBuild = process.env.NEXT_PHASE === "phase-production-build";
  if (parsed.data.NODE_ENV === "production" && !parsed.data.ANALYTICS_SALT && !isNextProductionBuild) {
    throw new Error("ANALYTICS_SALT is required in production");
  }

  return parsed.data;
}

export const env = validateEnv();
