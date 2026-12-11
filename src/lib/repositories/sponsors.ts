import { randomUUID } from "node:crypto";
import { z } from "zod";
import { isSafeAdTargetUrl } from "@/lib/ads";
import { db } from "@/lib/db";
import { bumpMemoryCacheVersion, withMemoryCache } from "@/lib/memory-cache";
import {
  sortSponsors,
  sponsorIsScheduledActive,
  sponsorPlacements,
  sponsorTiers,
  toPublicSponsor,
  type PublicSponsor,
  type SponsorPlacement,
  type SponsorRecord,
  type SponsorWriteInput,
} from "@/lib/sponsors";

export const SPONSORS_SETTING_KEY = "site_sponsors_v1";
export const SPONSOR_CLICKS_KEY_PREFIX = "sponsor_clicks:";
export const SPONSOR_IMPRESSIONS_KEY_PREFIX = "sponsor_impressions:";

function sponsorClickKey(id: string): string {
  return `${SPONSOR_CLICKS_KEY_PREFIX}${id}`;
}

function sponsorImpressionKey(id: string): string {
  return `${SPONSOR_IMPRESSIONS_KEY_PREFIX}${id}`;
}

function parseCounterDelta(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

async function loadSponsorCounterDeltas(
  ids: string[],
): Promise<{ clicks: Map<string, number>; impressions: Map<string, number> }> {
  const clicks = new Map<string, number>();
  const impressions = new Map<string, number>();
  if (ids.length === 0) return { clicks, impressions };
  try {
    const rows = await db.setting.findMany({
      where: {
        key: {
          in: [...ids.map(sponsorClickKey), ...ids.map(sponsorImpressionKey)],
        },
      },
      select: { key: true, value: true },
    });
    for (const row of rows) {
      if (row.key.startsWith(SPONSOR_CLICKS_KEY_PREFIX)) {
        const id = row.key.slice(SPONSOR_CLICKS_KEY_PREFIX.length);
        clicks.set(id, parseCounterDelta(row.value));
      } else if (row.key.startsWith(SPONSOR_IMPRESSIONS_KEY_PREFIX)) {
        const id = row.key.slice(SPONSOR_IMPRESSIONS_KEY_PREFIX.length);
        impressions.set(id, parseCounterDelta(row.value));
      }
    }
    return { clicks, impressions };
  } catch {
    return { clicks, impressions };
  }
}

const storedSponsorRecordSchema = z.object({
  id: z.string().min(1),
  nameFa: z.string().min(1),
  nameEn: z.string().nullable().default(null),
  taglineFa: z.string().nullable().default(null),
  taglineEn: z.string().nullable().default(null),
  tier: z.enum(sponsorTiers).default("gold"),
  logoUrl: z.string().min(1),
  targetUrl: z.string().min(1),
  badgeFa: z.string().nullable().default(null),
  badgeEn: z.string().nullable().default(null),
  placements: z.array(z.enum(sponsorPlacements)).min(1),
  active: z.boolean().default(true),
  priority: z.number().int().default(0),
  startsAt: z.string().nullable().default(null),
  endsAt: z.string().nullable().default(null),
  contactName: z.string().nullable().default(null),
  contactEmail: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  clicks: z.number().int().min(0).default(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

function parseStoredSponsors(raw: string | null | undefined): SponsorRecord[] {
  if (!raw) return [];
  try {
    const parsedJson = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsedJson)) return [];
    const items: SponsorRecord[] = [];
    for (const item of parsedJson) {
      const checked = storedSponsorRecordSchema.safeParse(item);
      if (checked.success) items.push(checked.data);
    }
    return sortSponsors(items);
  } catch {
    return [];
  }
}

async function loadSponsorsFromDb(): Promise<SponsorRecord[]> {
  try {
    const row = await db.setting.findUnique({
      where: { key: SPONSORS_SETTING_KEY },
      select: { value: true },
    });
    return parseStoredSponsors(row?.value);
  } catch {
    return [];
  }
}

async function saveSponsorsToDb(sponsors: SponsorRecord[]): Promise<void> {
  const sorted = sortSponsors(sponsors);
  await db.setting.upsert({
    where: { key: SPONSORS_SETTING_KEY },
    create: { key: SPONSORS_SETTING_KEY, value: JSON.stringify(sorted) },
    update: { value: JSON.stringify(sorted) },
  });
  bumpMemoryCacheVersion();
}

function normalizeWriteFields(input: SponsorWriteInput) {
  return {
    nameFa: input.nameFa.trim(),
    nameEn: input.nameEn?.trim() || null,
    taglineFa: input.taglineFa?.trim() || null,
    taglineEn: input.taglineEn?.trim() || null,
    tier: input.tier,
    logoUrl: input.logoUrl.trim(),
    targetUrl: input.targetUrl.trim(),
    badgeFa: input.badgeFa?.trim() || null,
    badgeEn: input.badgeEn?.trim() || null,
    placements: [...new Set(input.placements)],
    active: input.active,
    priority: input.priority,
    startsAt: input.startsAt || null,
    endsAt: input.endsAt || null,
    contactName: input.contactName?.trim() || null,
    contactEmail: input.contactEmail?.trim() || null,
    notes: input.notes?.trim() || null,
  };
}

export async function listAdminSponsors(): Promise<SponsorRecord[]> {
  const sponsors = await loadSponsorsFromDb();
  if (sponsors.length === 0) return [];
  const deltas = await loadSponsorCounterDeltas(sponsors.map((s) => s.id));
  return sponsors.map((sponsor) => ({
    ...sponsor,
    clicks: sponsor.clicks + (deltas.clicks.get(sponsor.id) ?? 0),
    impressions: (sponsor.impressions ?? 0) + (deltas.impressions.get(sponsor.id) ?? 0),
  }));
}

export async function listActiveSponsors(placement?: SponsorPlacement): Promise<PublicSponsor[]> {
  const records = await withMemoryCache("site:sponsors:v1", 60_000, loadSponsorsFromDb);
  const now = Date.now();
  return records
    .filter((s) => sponsorIsScheduledActive(s, now))
    .filter((s) => (!placement ? true : s.placements.includes(placement)))
    .map(toPublicSponsor);
}

export async function createAdminSponsor(input: SponsorWriteInput): Promise<SponsorRecord> {
  const current = await loadSponsorsFromDb();
  const nowIso = new Date().toISOString();
  const created: SponsorRecord = {
    id: randomUUID(),
    ...normalizeWriteFields(input),
    clicks: 0,
    impressions: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await saveSponsorsToDb([...current, created]);
  return created;
}

export async function updateAdminSponsor(
  id: string,
  input: SponsorWriteInput,
): Promise<SponsorRecord | null> {
  const current = await loadSponsorsFromDb();
  const index = current.findIndex((s) => s.id === id);
  if (index === -1) return null;
  const existing = current[index];
  const updated: SponsorRecord = {
    ...existing,
    ...normalizeWriteFields(input),
    updatedAt: new Date().toISOString(),
  };
  const next = [...current];
  next[index] = updated;
  await saveSponsorsToDb(next);
  const deltas = await loadSponsorCounterDeltas([id]);
  return {
    ...updated,
    clicks: updated.clicks + (deltas.clicks.get(id) ?? 0),
    impressions: (updated.impressions ?? 0) + (deltas.impressions.get(id) ?? 0),
  };
}

export async function deleteAdminSponsor(id: string): Promise<boolean> {
  const current = await loadSponsorsFromDb();
  const next = current.filter((s) => s.id !== id);
  if (next.length === current.length) return false;
  await saveSponsorsToDb(next);
  await db.setting
    .deleteMany({ where: { key: { in: [sponsorClickKey(id), sponsorImpressionKey(id)] } } })
    .catch(() => undefined);
  return true;
}

export async function recordSponsorClick(id: string): Promise<string | null> {
  const current = await withMemoryCache("site:sponsors:v1", 60_000, loadSponsorsFromDb);
  const sponsor = current.find((s) => s.id === id);
  if (!sponsor) return null;
  if (!sponsorIsScheduledActive(sponsor) || !isSafeAdTargetUrl(sponsor.targetUrl)) {
    return null;
  }
  const key = sponsorClickKey(sponsor.id);
  await db.$executeRaw`
    INSERT INTO "Setting" (key, value, "updatedAt")
    VALUES (${key}, '1', NOW())
    ON CONFLICT (key) DO UPDATE
    SET value = ((COALESCE(NULLIF("Setting".value, ''), '0'))::bigint + 1)::text,
        "updatedAt" = NOW()
  `;
  return sponsor.targetUrl;
}

/**
 * Atomically increments sponsor impression count in Setting (`sponsor_impressions:<id>`)
 * without wiping global L1 memory cache.
 */
export async function recordSponsorImpression(id: string): Promise<boolean> {
  const current = await withMemoryCache("site:sponsors:v1", 60_000, loadSponsorsFromDb);
  const sponsor = current.find((s) => s.id === id);
  if (!sponsor || !sponsorIsScheduledActive(sponsor)) return false;
  const key = sponsorImpressionKey(sponsor.id);
  await db.$executeRaw`
    INSERT INTO "Setting" (key, value, "updatedAt")
    VALUES (${key}, '1', NOW())
    ON CONFLICT (key) DO UPDATE
    SET value = ((COALESCE(NULLIF("Setting".value, ''), '0'))::bigint + 1)::text,
        "updatedAt" = NOW()
  `;
  return true;
}
