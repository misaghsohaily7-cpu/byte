import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { bumpMemoryCacheVersion, withMemoryCache } from "@/lib/memory-cache";
import { isSafeOutboundUrlSyntax } from "@/lib/ssrf-syntax";

export const SMS_AUTH_CONFIG_KEY = "sms_auth_config_v1";

export const smsProviders = [
  "dev_local",
  "kavenegar",
  "sms_ir",
  "melipayamak",
  "custom_webhook",
] as const;

export type SmsProvider = (typeof smsProviders)[number];

const safeHttpsUrlSchema = z
  .string()
  .trim()
  .max(300)
  .default("")
  .refine((val) => !val || isSafeOutboundUrlSyntax(val), "url_must_be_https");

export const smsAuthConfigSchema = z.object({
  enabled: z.boolean().default(true),
  provider: z.enum(smsProviders).default("dev_local"),
  templateName: z.string().trim().max(80).default("byte-otp"),
  senderNumber: z.string().trim().max(32).default(""),
  customWebhookUrl: safeHttpsUrlSchema,
  otpTtlSeconds: z.coerce.number().int().min(60).max(600).default(180),
  resendCooldownSeconds: z.coerce.number().int().min(30).max(180).default(60),
  allowNewRegistration: z.boolean().default(true),
});

export type SmsAuthConfig = z.infer<typeof smsAuthConfigSchema>;

export const DEFAULT_SMS_AUTH_CONFIG: SmsAuthConfig = smsAuthConfigSchema.parse({});

export type PublicSmsAuthConfig = {
  enabled: boolean;
  otpTtlSeconds: number;
  resendCooldownSeconds: number;
  allowNewRegistration: boolean;
};

export function toPublicSmsAuthConfig(config: SmsAuthConfig): PublicSmsAuthConfig {
  return {
    enabled: config.enabled,
    otpTtlSeconds: config.otpTtlSeconds,
    resendCooldownSeconds: config.resendCooldownSeconds,
    allowNewRegistration: config.allowNewRegistration,
  };
}

export function parseSmsAuthConfig(raw: unknown): SmsAuthConfig {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return DEFAULT_SMS_AUTH_CONFIG;
    }
  }
  const parsed = smsAuthConfigSchema.safeParse(candidate ?? {});
  return parsed.success ? parsed.data : DEFAULT_SMS_AUTH_CONFIG;
}

export const getSmsAuthConfig = cache(async (): Promise<SmsAuthConfig> => {
  return withMemoryCache("setting:sms_auth_config_v1", 60_000, async () => {
    try {
      const row = await db.setting.findUnique({ where: { key: SMS_AUTH_CONFIG_KEY } });
      return row ? parseSmsAuthConfig(row.value) : DEFAULT_SMS_AUTH_CONFIG;
    } catch {
      return DEFAULT_SMS_AUTH_CONFIG;
    }
  });
});

export async function saveSmsAuthConfig(input: SmsAuthConfig): Promise<SmsAuthConfig> {
  const clean = smsAuthConfigSchema.parse(input);
  await db.setting.upsert({
    where: { key: SMS_AUTH_CONFIG_KEY },
    create: { key: SMS_AUTH_CONFIG_KEY, value: JSON.stringify(clean) },
    update: { value: JSON.stringify(clean) },
  });
  bumpMemoryCacheVersion();
  return clean;
}
