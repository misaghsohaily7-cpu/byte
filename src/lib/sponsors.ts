import { z } from "zod";
import { isSafeAdImageUrl, isSafeAdTargetUrl } from "@/lib/ads";

export const sponsorTiers = ["platinum", "gold", "silver", "community"] as const;
export type SponsorTier = (typeof sponsorTiers)[number];

export const sponsorPlacements = ["home_strip", "footer_bar", "article_footer"] as const;
export type SponsorPlacement = (typeof sponsorPlacements)[number];

export const SPONSOR_TIER_META: Record<
  SponsorTier,
  { rank: number; labelFa: string; labelEn: string; descFa: string; descEn: string }
> = {
  platinum: {
    rank: 0,
    labelFa: "پلاتینیوم",
    labelEn: "Platinum",
    descFa: "حامی اصلی سایت با اولویت نمایش نخست",
    descEn: "Headline brand partner displayed first",
  },
  gold: {
    rank: 1,
    labelFa: "طلایی",
    labelEn: "Gold",
    descFa: "حامی کلیدی کمپین‌ها و بخش‌های اصلی",
    descEn: "Featured sponsor for core sections",
  },
  silver: {
    rank: 2,
    labelFa: "نقره‌ای",
    labelEn: "Silver",
    descFa: "حامی استاندارد محتوا و وبلاگ",
    descEn: "Standard editorial and catalog supporter",
  },
  community: {
    rank: 3,
    labelFa: "همراه بایت",
    labelEn: "Community",
    descFa: "همراه و حامی جامعه آشپزی بایت",
    descEn: "Community supporter badge",
  },
};

export const SPONSOR_PLACEMENT_META: Record<
  SponsorPlacement,
  { labelFa: string; labelEn: string }
> = {
  home_strip: { labelFa: "نوار حامیان صفحه اصلی", labelEn: "Homepage Sponsor Strip" },
  footer_bar: { labelFa: "نوار حامیان بالای فوتر", labelEn: "Footer Sponsor Bar" },
  article_footer: { labelFa: "پایین مقاله‌های مجله", labelEn: "Log Article Footer" },
};

const isoDate = z.string().datetime({ offset: true }).nullable().optional();

const safeRequiredLogoUrl = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(isSafeAdImageUrl, "logo_must_be_site_path_or_https");

const safeTargetUrl = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(isSafeAdTargetUrl, "target_must_be_site_path_or_https");

export const sponsorWriteSchema = z
  .object({
    id: z.string().trim().min(1).max(80).optional(),
    nameFa: z.string().trim().min(2).max(80),
    nameEn: z.string().trim().max(80).nullable().optional(),
    taglineFa: z.string().trim().max(160).nullable().optional(),
    taglineEn: z.string().trim().max(160).nullable().optional(),
    tier: z.enum(sponsorTiers).default("gold"),
    logoUrl: safeRequiredLogoUrl,
    targetUrl: safeTargetUrl,
    badgeFa: z.string().trim().max(40).nullable().optional(),
    badgeEn: z.string().trim().max(40).nullable().optional(),
    placements: z.array(z.enum(sponsorPlacements)).min(1).default(["home_strip", "footer_bar"]),
    active: z.boolean().default(true),
    priority: z.number().int().min(0).max(10_000).default(0),
    startsAt: isoDate,
    endsAt: isoDate,
    contactName: z.string().trim().max(80).nullable().optional(),
    contactEmail: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "invalid_contact_email"),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((item, ctx) => {
    if (item.startsAt && item.endsAt && Date.parse(item.endsAt) <= Date.parse(item.startsAt)) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "invalid_schedule" });
    }
  });

export type SponsorWriteInput = z.infer<typeof sponsorWriteSchema>;

export type SponsorRecord = {
  id: string;
  nameFa: string;
  nameEn: string | null;
  taglineFa: string | null;
  taglineEn: string | null;
  tier: SponsorTier;
  logoUrl: string;
  targetUrl: string;
  badgeFa: string | null;
  badgeEn: string | null;
  placements: SponsorPlacement[];
  active: boolean;
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
  contactName: string | null;
  contactEmail: string | null;
  notes: string | null;
  clicks: number;
  impressions?: number;
  createdAt: string;
  updatedAt: string;
};

export type PublicSponsor = {
  id: string;
  nameFa: string;
  nameEn: string | null;
  taglineFa: string | null;
  taglineEn: string | null;
  tier: SponsorTier;
  logoUrl: string;
  targetUrl: string;
  badgeFa: string | null;
  badgeEn: string | null;
  placements: SponsorPlacement[];
};

export function sponsorIsScheduledActive(
  sponsor: { active: boolean; startsAt: string | null; endsAt: string | null },
  nowMs = Date.now(),
): boolean {
  if (!sponsor.active) return false;
  if (sponsor.startsAt) {
    const startMs = Date.parse(sponsor.startsAt);
    if (!Number.isFinite(startMs) || startMs > nowMs) return false;
  }
  if (sponsor.endsAt) {
    const endMs = Date.parse(sponsor.endsAt);
    if (!Number.isFinite(endMs) || endMs <= nowMs) return false;
  }
  return true;
}

export function sortSponsors(list: SponsorRecord[]): SponsorRecord[] {
  return [...list].sort((a, b) => {
    const tierDiff = SPONSOR_TIER_META[a.tier].rank - SPONSOR_TIER_META[b.tier].rank;
    if (tierDiff !== 0) return tierDiff;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function toPublicSponsor(record: SponsorRecord): PublicSponsor {
  return {
    id: record.id,
    nameFa: record.nameFa,
    nameEn: record.nameEn,
    taglineFa: record.taglineFa,
    taglineEn: record.taglineEn,
    tier: record.tier,
    logoUrl: record.logoUrl,
    targetUrl: record.targetUrl,
    badgeFa: record.badgeFa,
    badgeEn: record.badgeEn,
    placements: record.placements,
  };
}

export function computeSponsorStats(list: SponsorRecord[]) {
  const byTier: Record<SponsorTier, number> = {
    platinum: 0,
    gold: 0,
    silver: 0,
    community: 0,
  };
  let active = 0;
  let totalClicks = 0;
  let totalImpressions = 0;
  const now = Date.now();
  for (const s of list) {
    byTier[s.tier] += 1;
    totalClicks += s.clicks;
    totalImpressions += s.impressions ?? 0;
    if (sponsorIsScheduledActive(s, now)) active += 1;
  }
  const ctrPct = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : null;
  return { total: list.length, active, totalClicks, totalImpressions, ctrPct, byTier };
}
