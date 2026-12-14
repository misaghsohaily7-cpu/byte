import { z } from "zod";
import { normalizeIranMobile } from "@/lib/sms/phone";

export const smsAudienceSegments = [
  "all_sms_users",
  "club_members",
  "non_members",
  "partners",
  "custom_numbers",
] as const;

export type SmsAudienceSegment = (typeof smsAudienceSegments)[number];

export const SMS_CAMPAIGN_PRESETS: Array<{
  id: string;
  labelFa: string;
  labelEn: string;
  title: string;
  message: string;
}> = [
  {
    id: "shop_sale",
    labelFa: "کمپین تخفیف فروشگاه و کلاب",
    labelEn: "Shop & Club Discount",
    title: "تخفیف ویژه بایت",
    message: "بایت | تخفیف ویژه محصولات فروشگاه و عضویت بایت کلاب تا پایان هفته فعال شد: https://byte.food/club",
  },
  {
    id: "new_drop",
    labelFa: "معرفی دستور و مقاله جدید",
    labelEn: "New Editorial Drop",
    title: "انتشار دستور جدید بایت",
    message: "بایت | دستورپخت و یادداشت فنی جدید منتشر شد. همین الان در سایت ببینید: https://byte.food/recipes",
  },
  {
    id: "pro_renewal",
    labelFa: "یادآوری امکانات اشتراک پرو",
    labelEn: "Pro Upgrade Reminder",
    title: "ارتقا به بایت پرو",
    message: "بایت | ماشین‌حساب دقیق نان، دستیار هوش مصنوعی آشپزخانه و دستورهای پرو در دسترس است: https://byte.food/club",
  },
  {
    id: "seasonal",
    labelFa: "تبریک مناسبتی بایت",
    labelEn: "Seasonal Greeting",
    title: "تبریک مناسبتی بایت",
    message: "بایت | فرارسیدن این مناسبت مبارک! ویژه‌برنامه و دستورهای فصلی در سایت آماده است: https://byte.food",
  },
];

export function estimateSmsSegments(text: string): {
  chars: number;
  segments: number;
  isUnicode: boolean;
} {
  const chars = text.length;
  const isUnicode = /[^\u0000-\u007F]/.test(text);
  if (chars === 0) return { chars: 0, segments: 0, isUnicode };
  if (isUnicode) {
    const segments = chars <= 70 ? 1 : Math.ceil(chars / 67);
    return { chars, segments, isUnicode };
  }
  const segments = chars <= 160 ? 1 : Math.ceil(chars / 153);
  return { chars, segments, isUnicode };
}

export function parseCustomIranPhones(raw: string): string[] {
  const tokens = raw
    .split(/[\n,;،؛\s]+/)
    .map((t) => normalizeIranMobile(t))
    .filter((p): p is string => Boolean(p));
  return Array.from(new Set(tokens));
}

export const smsCampaignRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    audience: z.enum(smsAudienceSegments),
    message: z.string().trim().min(5).max(450),
    customPhones: z.string().max(20_000).optional().default(""),
    dryRun: z.boolean().optional().default(false),
    testPhone: z.string().trim().max(32).optional().default(""),
  })
  .superRefine((input, ctx) => {
    if (input.testPhone) {
      if (!normalizeIranMobile(input.testPhone)) {
        ctx.addIssue({ code: "custom", path: ["testPhone"], message: "invalid_test_phone" });
      }
      return;
    }
    if (input.audience === "custom_numbers" && parseCustomIranPhones(input.customPhones).length === 0) {
      ctx.addIssue({ code: "custom", path: ["customPhones"], message: "no_valid_custom_phones" });
    }
  });

export type SmsCampaignRequest = z.infer<typeof smsCampaignRequestSchema>;

export const smsCampaignProviders = [
  "kavenegar",
  "sms_ir",
  "melipayamak",
  "custom_webhook",
  "dev_simulated",
] as const;

export type SmsCampaignProvider = (typeof smsCampaignProviders)[number];

export type SmsCampaignHistoryEntry = {
  id: string;
  title: string;
  audience: SmsAudienceSegment;
  messagePreview: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  segments: number;
  provider: SmsCampaignProvider;
  actorEmail: string;
  createdAt: string;
};

export type SmsAudienceCounts = Record<Exclude<SmsAudienceSegment, "custom_numbers">, number>;
