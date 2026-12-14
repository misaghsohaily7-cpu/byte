import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";
import { isSafeOutboundUrlSyntax } from "@/lib/ssrf-syntax";

export const ASSISTANT_CONFIG_KEY = "assistant_config_v1";

export const assistantProviders = ["builtin", "gemini", "openai_compatible"] as const;
export type AssistantProvider = (typeof assistantProviders)[number];

const safeHttpsUrlSchema = z
  .string()
  .trim()
  .max(400)
  .default("")
  .refine((val) => !val || isSafeOutboundUrlSyntax(val), "url_must_be_https");

export const assistantConfigSchema = z.object({
  enabled: z.boolean().default(true),
  provider: z.enum(assistantProviders).default("builtin"),
  model: z.string().trim().min(1).max(80).default("gemini-2.5-flash"),
  apiBaseUrl: safeHttpsUrlSchema,
  assistantNameFa: z.string().trim().min(2).max(60).default("دستیار هوشمند بایت"),
  assistantNameEn: z.string().trim().min(2).max(60).default("BYTE Kitchen AI"),
  welcomeFa: z.string().trim().max(240).default("سؤال پخت، درصد خمیر یا ابزار دقیق دارید؟ بپرسید تا راهنمایی‌تان کنم."),
  welcomeEn: z.string().trim().max(240).default("Ask about dough hydration, recipes, scaling, or brewing."),
  freeDailyLimit: z.coerce.number().int().min(1).max(50).default(4),
  clubDailyLimit: z.coerce.number().int().min(1).max(200).default(25),
  proDailyLimit: z.coerce.number().int().min(1).max(1000).default(120),
  freeUpsellFa: z.string().trim().max(300).default("برای دریافت تحلیل عمیق سرآشپز، عیب‌یابی دقیق فرمول و سقف گفت‌وگوی بالاتر، اشتراک BYTE LAB یا STUDIO را فعال کنید."),
  freeUpsellEn: z.string().trim().max(300).default("Upgrade to BYTE LAB or STUDIO Pro for deep chef guidance, formula troubleshooting, and higher daily limits."),
  freeSystemPrompt: z.string().trim().max(1500).default(
    "You are BYTE Kitchen AI. Keep replies brief and helpful for free users with 1 quick tip, then politely highlight how BYTE LAB / BYTE STUDIO Pro unlocks full formula troubleshooting and unlimited depth.",
  ),
  proSystemPrompt: z.string().trim().max(1500).default(
    "You are BYTE Master Culinary & Food Science Advisor for Pro members. Provide detailed, quantitative, step-by-step guidance covering baker's percentages, fermentation temperature, troubleshooting, and workshop scaling.",
  ),
  showOnFree: z.boolean().default(true),
  showOnClub: z.boolean().default(true),
  showOnPro: z.boolean().default(true),
});

export type AssistantConfig = z.infer<typeof assistantConfigSchema>;

export const DEFAULT_ASSISTANT_CONFIG: AssistantConfig = assistantConfigSchema.parse({});

export type PublicAssistantConfig = {
  enabled: boolean;
  assistantNameFa: string;
  assistantNameEn: string;
  welcomeFa: string;
  welcomeEn: string;
  freeDailyLimit: number;
  clubDailyLimit: number;
  proDailyLimit: number;
  freeUpsellFa: string;
  freeUpsellEn: string;
  showOnFree: boolean;
  showOnClub: boolean;
  showOnPro: boolean;
};

export function toPublicAssistantConfig(config: AssistantConfig): PublicAssistantConfig {
  return {
    enabled: config.enabled,
    assistantNameFa: config.assistantNameFa,
    assistantNameEn: config.assistantNameEn,
    welcomeFa: config.welcomeFa,
    welcomeEn: config.welcomeEn,
    freeDailyLimit: config.freeDailyLimit,
    clubDailyLimit: config.clubDailyLimit,
    proDailyLimit: config.proDailyLimit,
    freeUpsellFa: config.freeUpsellFa,
    freeUpsellEn: config.freeUpsellEn,
    showOnFree: config.showOnFree,
    showOnClub: config.showOnClub,
    showOnPro: config.showOnPro,
  };
}

export function parseAssistantConfig(raw: unknown): AssistantConfig {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return DEFAULT_ASSISTANT_CONFIG;
    }
  }
  const parsed = assistantConfigSchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_ASSISTANT_CONFIG;
}

export const getAssistantConfig = cache(async (): Promise<AssistantConfig> => {
  return withMemoryCache("assistant:config:v1", 60_000, async () => {
    try {
      const row = await db.setting.findUnique({
        where: { key: ASSISTANT_CONFIG_KEY },
        select: { value: true },
      });
      if (!row?.value) return DEFAULT_ASSISTANT_CONFIG;
      return parseAssistantConfig(row.value);
    } catch {
      return DEFAULT_ASSISTANT_CONFIG;
    }
  });
});

export async function getPublicAssistantConfig(): Promise<PublicAssistantConfig> {
  return toPublicAssistantConfig(await getAssistantConfig());
}

export async function saveAssistantConfig(config: AssistantConfig): Promise<AssistantConfig> {
  const normalized = assistantConfigSchema.parse(config);
  await db.setting.upsert({
    where: { key: ASSISTANT_CONFIG_KEY },
    create: { key: ASSISTANT_CONFIG_KEY, value: JSON.stringify(normalized) },
    update: { value: JSON.stringify(normalized) },
  });
  return normalized;
}
