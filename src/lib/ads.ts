import { z } from "zod";

export const adSlots = [
  "top_leaderboard",
  "home_hero_below",
  "home_rail_top",
  "home_rail_sticky",
  "home_infeed",
  "detail_sidebar",
] as const;

export type AdSlot = (typeof adSlots)[number];

export const AD_SLOT_META: Record<
  AdSlot,
  {
    labelFa: string;
    labelEn: string;
    sizeHint: string;
    descriptionFa: string;
    descriptionEn: string;
  }
> = {
  top_leaderboard: {
    labelFa: "بنر سراسری بالای صفحه",
    labelEn: "Top Global Leaderboard",
    sizeHint: "970×90 / 728×90",
    descriptionFa: "زیر هدر در تمام صفحات عمومی نمایش داده می‌شود.",
    descriptionEn: "Rendered beneath the header across all public routes.",
  },
  home_hero_below: {
    labelFa: "بنر زیر هیروی صفحه اصلی",
    labelEn: "Home Hero Banner",
    sizeHint: "1200×140",
    descriptionFa: "بلافاصله زیر موزاییک اصلی صفحه نخست.",
    descriptionEn: "Full-width strip directly below the homepage bento hero.",
  },
  home_rail_top: {
    labelFa: "سایدبار صفحه اصلی (بالا)",
    labelEn: "Home Sidebar Top",
    sizeHint: "300×250",
    descriptionFa: "بالای ستون کناری صفحه اصلی در کنار فید مطالب.",
    descriptionEn: "Top unit inside the homepage portal sidebar rail.",
  },
  home_rail_sticky: {
    labelFa: "سایدبار چسبان صفحه اصلی",
    labelEn: "Home Sidebar Sticky",
    sizeHint: "300×600",
    descriptionFa: "در ستون کناری صفحه اصلی هنگام اسکرول ثابت می‌ماند.",
    descriptionEn: "Sticky skyscraper slot inside the homepage portal sidebar.",
  },
  home_infeed: {
    labelFa: "بنر میان فید صفحه اصلی",
    labelEn: "Home In-Feed Banner",
    sizeHint: "728×120",
    descriptionFa: "بین کارت‌های فید تازه‌های صفحه اصلی نمایش داده می‌شود.",
    descriptionEn: "Mid-feed banner inserted after the third homepage feed item.",
  },
  detail_sidebar: {
    labelFa: "سایدبار صفحه مقاله",
    labelEn: "Article Detail Sidebar",
    sizeHint: "300×250 / 300×600",
    descriptionFa: "در کنار متن مقاله‌های مجله نمایش داده می‌شود.",
    descriptionEn: "Sticky sidebar unit beside /log/[slug] article content.",
  },
};

export function isSafeAdImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("/media/")) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

export function isSafeAdTargetUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

const isoDate = z.string().datetime({ offset: true }).nullable().optional();

const safeRequiredImageUrl = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(isSafeAdImageUrl, "image_must_be_site_path_or_https");

const safeOptionalImageUrl = z
  .string()
  .trim()
  .max(1000)
  .nullable()
  .optional()
  .transform((value) => (value ? value : null))
  .refine((value) => !value || isSafeAdImageUrl(value), "image_must_be_site_path_or_https");

const safeTargetUrl = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(isSafeAdTargetUrl, "target_must_be_site_path_or_https");

export const adCampaignWriteSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    slot: z.enum(adSlots),
    imageUrl: safeRequiredImageUrl,
    mobileImageUrl: safeOptionalImageUrl,
    altFa: z.string().trim().min(2).max(200),
    altEn: z.string().trim().max(200).nullable().optional(),
    targetUrl: safeTargetUrl,
    sponsorName: z.string().trim().max(80).nullable().optional(),
    badgeLabelFa: z.string().trim().max(40).nullable().optional(),
    badgeLabelEn: z.string().trim().max(40).nullable().optional(),
    active: z.boolean().default(true),
    priority: z.number().int().min(0).max(10_000).default(0),
    startsAt: isoDate,
    endsAt: isoDate,
  })
  .superRefine((campaign, ctx) => {
    if (campaign.startsAt && campaign.endsAt && Date.parse(campaign.endsAt) <= Date.parse(campaign.startsAt)) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "invalid_schedule" });
    }
  });

export type AdCampaignWriteInput = z.infer<typeof adCampaignWriteSchema>;

export function adCampaignIsScheduledActive(
  ad: { active: boolean; startsAt: string | Date | null; endsAt: string | Date | null },
  nowMs = Date.now(),
): boolean {
  if (!ad.active) return false;
  if (ad.startsAt) {
    const startMs = ad.startsAt instanceof Date ? ad.startsAt.getTime() : Date.parse(ad.startsAt);
    if (!Number.isFinite(startMs) || startMs > nowMs) return false;
  }
  if (ad.endsAt) {
    const endMs = ad.endsAt instanceof Date ? ad.endsAt.getTime() : Date.parse(ad.endsAt);
    if (!Number.isFinite(endMs) || endMs <= nowMs) return false;
  }
  return true;
}

export function isAdSchemaMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; meta?: { table?: unknown; column?: unknown }; message?: unknown };
  if (record.code !== "P2021" && record.code !== "P2022") return false;
  const target = `${String(record.meta?.table ?? "")} ${String(record.meta?.column ?? "")} ${String(record.message ?? "")}`;
  return target.includes("AdCampaign");
}
