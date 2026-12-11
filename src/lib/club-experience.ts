import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";

export const CLUB_EXPERIENCE_KEY = "club_experience_v1";

export const clubExperienceSchema = z.object({
  challenge: z.object({
    enabled: z.boolean().default(true),
    monthLabelFa: z.string().trim().max(60).default("چالش این ماه"),
    monthLabelEn: z.string().trim().max(60).default("Monthly Challenge"),
    titleFa: z.string().trim().max(120).default("چالش پخت خمیر ۷۲ ساعته یا اسپرسوی ۱:۲"),
    titleEn: z.string().trim().max(120).default("72-Hour Dough & Precision Brew Challenge"),
    summaryFa: z.string().trim().max(400).default("دستور هدف را با تایمر حالت پخت کامل کن، دمای محیط یا زمان تخمیر را ثبت کن و نشان ویژه این ماه را روی پروفایل دریافت کن."),
    summaryEn: z.string().trim().max(400).default("Complete the featured recipe in Cook Mode, log your notes, and unlock this month’s active baker badge."),
    targetRecipeSlug: z.string().trim().max(120).default(""),
    targetToolSlug: z.string().trim().max(120).default("pizza-dough"),
    badgeFa: z.string().trim().max(60).default("نشان پخت دقیق"),
    badgeEn: z.string().trim().max(60).default("Precision Badge"),
    proTipTeaserFa: z.string().trim().max(240).default("اختلاف ۳ درصدی هیدراتاسیون یا ۲ درجه دمای محیط باعث می‌شود بافت خمیر در ساعت ۱۲ تخمیر سرد کاملاً متفاوت شود…"),
    proTipTeaserEn: z.string().trim().max(240).default("Just a 3% hydration shift or 2°C ambient swing changes cold-fermentation crumb structure noticeably…"),
  }),
  perks: z.object({
    shopDiscountPct: z.coerce.number().int().min(0).max(50).default(5),
    clubFreeShippingToman: z.coerce.number().int().min(0).max(50_000_000).default(1_200_000),
    monthlyTrialKeys: z.coerce.number().int().min(0).max(10).default(1),
    referralBonusDays: z.coerce.number().int().min(0).max(90).default(7),
  }),
  studioShowcase: z.object({
    enabled: z.boolean().default(true),
    headlineFa: z.string().trim().max(140).default("پیش‌نمایش برگه تولید کارگاهی و بهای تمام‌شده برای کافه‌ها و نانوایی‌ها"),
    headlineEn: z.string().trim().max(140).default("Live commercial production sheet & costing preview for bakeries & cafés"),
  }),
});

export type ClubExperienceConfig = z.infer<typeof clubExperienceSchema>;

export const DEFAULT_CLUB_EXPERIENCE: ClubExperienceConfig = clubExperienceSchema.parse({
  challenge: {},
  perks: {},
  studioShowcase: {},
});

export function parseClubExperience(raw: unknown): ClubExperienceConfig {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return DEFAULT_CLUB_EXPERIENCE;
    }
  }
  const parsed = clubExperienceSchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_CLUB_EXPERIENCE;
}

export const getClubExperience = cache(async (): Promise<ClubExperienceConfig> => {
  return withMemoryCache("club:experience:v1", 60_000, async () => {
    try {
      const row = await db.setting.findUnique({
        where: { key: CLUB_EXPERIENCE_KEY },
        select: { value: true },
      });
      if (!row?.value) return DEFAULT_CLUB_EXPERIENCE;
      return parseClubExperience(row.value);
    } catch {
      return DEFAULT_CLUB_EXPERIENCE;
    }
  });
});

export async function saveClubExperience(config: ClubExperienceConfig): Promise<ClubExperienceConfig> {
  const normalized = clubExperienceSchema.parse(config);
  await db.setting.upsert({
    where: { key: CLUB_EXPERIENCE_KEY },
    create: { key: CLUB_EXPERIENCE_KEY, value: JSON.stringify(normalized) },
    update: { value: JSON.stringify(normalized) },
  });
  return normalized;
}
