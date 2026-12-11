import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";
import {
  adCampaignIsScheduledActive,
  adSlots,
  isAdSchemaMissing,
  isSafeAdTargetUrl,
  type AdCampaignWriteInput,
  type AdSlot,
} from "@/lib/ads";

export type PublicAdBanner = {
  id: string;
  slot: AdSlot;
  imageUrl: string;
  mobileImageUrl: string | null;
  altFa: string;
  altEn: string | null;
  targetUrl: string;
  sponsorName: string | null;
  badgeLabelFa: string | null;
  badgeLabelEn: string | null;
};

export type AdminAdCampaign = PublicAdBanner & {
  title: string;
  active: boolean;
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
  clickCount: number;
  impressionCount: number;
  createdAt: string;
  updatedAt: string;
};

type AdRow = {
  id: string;
  title: string;
  slot: string;
  imageUrl: string;
  mobileImageUrl: string | null;
  altFa: string;
  altEn: string | null;
  targetUrl: string;
  sponsorName: string | null;
  badgeLabelFa: string | null;
  badgeLabelEn: string | null;
  active: boolean;
  priority: number;
  startsAt: Date | null;
  endsAt: Date | null;
  clickCount: number;
  impressionCount: number;
  createdAt: Date;
  updatedAt: Date;
};

const VALID_AD_SLOTS = new Set<string>(adSlots);

function toAdminAdCampaign(row: AdRow): AdminAdCampaign {
  return {
    id: row.id,
    title: row.title,
    slot: (VALID_AD_SLOTS.has(row.slot) ? row.slot : "top_leaderboard") as AdSlot,
    imageUrl: row.imageUrl,
    mobileImageUrl: row.mobileImageUrl,
    altFa: row.altFa,
    altEn: row.altEn,
    targetUrl: row.targetUrl,
    sponsorName: row.sponsorName,
    badgeLabelFa: row.badgeLabelFa,
    badgeLabelEn: row.badgeLabelEn,
    active: row.active,
    priority: row.priority,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    clickCount: row.clickCount,
    impressionCount: row.impressionCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toPublicAdBanner(row: {
  id: string;
  slot: string;
  imageUrl: string;
  mobileImageUrl: string | null;
  altFa: string;
  altEn: string | null;
  targetUrl: string;
  sponsorName: string | null;
  badgeLabelFa: string | null;
  badgeLabelEn: string | null;
}): PublicAdBanner | null {
  if (!VALID_AD_SLOTS.has(row.slot)) return null;
  return {
    id: row.id,
    slot: row.slot as AdSlot,
    imageUrl: row.imageUrl,
    mobileImageUrl: row.mobileImageUrl,
    altFa: row.altFa,
    altEn: row.altEn,
    targetUrl: row.targetUrl,
    sponsorName: row.sponsorName,
    badgeLabelFa: row.badgeLabelFa,
    badgeLabelEn: row.badgeLabelEn,
  };
}

function adData(input: AdCampaignWriteInput) {
  return {
    title: input.title.trim(),
    slot: input.slot,
    imageUrl: input.imageUrl.trim(),
    mobileImageUrl: input.mobileImageUrl?.trim() || null,
    altFa: input.altFa.trim(),
    altEn: input.altEn?.trim() || null,
    targetUrl: input.targetUrl.trim(),
    sponsorName: input.sponsorName?.trim() || null,
    badgeLabelFa: input.badgeLabelFa?.trim() || null,
    badgeLabelEn: input.badgeLabelEn?.trim() || null,
    active: input.active,
    priority: input.priority,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
  };
}

function emptySlotBuckets(): Record<AdSlot, PublicAdBanner[]> {
  return Object.fromEntries(adSlots.map((slot) => [slot, [] as PublicAdBanner[]])) as Record<
    AdSlot,
    PublicAdBanner[]
  >;
}

/**
 * Fetches currently active and in-window ad banners for the requested slots.
 * Gracefully returns empty buckets if the AdCampaign table is unavailable.
 */
export async function listActiveAdsForSlots(
  slots: readonly AdSlot[],
): Promise<Record<AdSlot, PublicAdBanner[]>> {
  const uniqueSlots = Array.from(new Set(slots)).sort();
  if (uniqueSlots.length === 0) return emptySlotBuckets();

  const cachedRows = await withMemoryCache(
    `ads:slots:${uniqueSlots.join(",")}`,
    60_000,
    async () => {
      const now = new Date();
      try {
        return await db.adCampaign.findMany({
          where: {
            active: true,
            slot: { in: uniqueSlots },
            AND: [
              { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
              { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            ],
          },
          orderBy: [{ priority: "asc" }, { updatedAt: "desc" }, { id: "asc" }],
          select: {
            id: true,
            slot: true,
            imageUrl: true,
            mobileImageUrl: true,
            altFa: true,
            altEn: true,
            targetUrl: true,
            sponsorName: true,
            badgeLabelFa: true,
            badgeLabelEn: true,
            active: true,
            startsAt: true,
            endsAt: true,
          },
        });
      } catch (error) {
        if (isAdSchemaMissing(error)) return [];
        throw error;
      }
    },
  );

  const buckets = emptySlotBuckets();
  const nowMs = Date.now();
  for (const row of cachedRows) {
    if (!adCampaignIsScheduledActive(row, nowMs)) continue;
    const banner = toPublicAdBanner(row);
    if (banner) buckets[banner.slot].push(banner);
  }
  return buckets;
}

export async function listAdminAdCampaigns(): Promise<AdminAdCampaign[]> {
  try {
    const rows = await db.adCampaign.findMany({
      orderBy: [{ slot: "asc" }, { priority: "asc" }, { updatedAt: "desc" }],
    });
    return rows.map(toAdminAdCampaign);
  } catch (error) {
    if (isAdSchemaMissing(error)) return [];
    throw error;
  }
}

export async function createAdminAdCampaign(
  input: AdCampaignWriteInput,
): Promise<AdminAdCampaign> {
  const row = await db.adCampaign.create({
    data: adData(input),
  });
  return toAdminAdCampaign(row);
}

export async function updateAdminAdCampaign(
  id: string,
  input: AdCampaignWriteInput,
): Promise<AdminAdCampaign | null> {
  try {
    const row = await db.adCampaign.update({
      where: { id },
      data: adData(input),
    });
    return toAdminAdCampaign(row);
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return null;
    throw error;
  }
}

export async function deleteAdminAdCampaign(id: string): Promise<boolean> {
  try {
    await db.adCampaign.delete({ where: { id } });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === "P2025") return false;
    throw error;
  }
}

/**
 * Increments campaign click count only when active & within schedule, then returns
 * a validated destination URL (or null if missing/expired/unsafe).
 */
export async function recordAdClick(id: string): Promise<string | null> {
  try {
    const campaign = await db.adCampaign.findUnique({
      where: { id },
      select: {
        id: true,
        active: true,
        startsAt: true,
        endsAt: true,
        targetUrl: true,
      },
    });
    if (!campaign || !adCampaignIsScheduledActive(campaign)) return null;
    if (!isSafeAdTargetUrl(campaign.targetUrl)) return null;
    await db.adCampaign.update({
      where: { id: campaign.id },
      data: { clickCount: { increment: 1 } },
    });
    return campaign.targetUrl.trim();
  } catch (error) {
    if (isAdSchemaMissing(error)) return null;
    throw error;
  }
}

/**
 * Atomically increments campaign impressionCount for an active campaign without
 * invalidating any L1 memory cache.
 */
export async function recordAdImpression(id: string): Promise<boolean> {
  try {
    const res = await db.adCampaign.updateMany({
      where: { id, active: true },
      data: { impressionCount: { increment: 1 } },
    });
    return res.count > 0;
  } catch (error) {
    if (isAdSchemaMissing(error)) return false;
    throw error;
  }
}
