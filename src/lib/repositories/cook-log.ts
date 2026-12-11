import { z } from "zod";
import { db } from "@/lib/db";
import {
  computeKitchenMilestones,
  type CookedRecipeEntry,
  type KitchenBadge,
} from "@/lib/kitchen-activity";
import { isSafeOutboundUrlSyntax } from "@/lib/ssrf-syntax";

const COOK_DEDUPE_WINDOW_MS = 5 * 60_000;
const MAX_LIST_LIMIT = 100;
const MAX_SYNC_ITEMS = 50;
const MAX_NOTE_LENGTH = 240;
const MAX_PHOTO_URL_LENGTH = 500;
const SAFE_LOCAL_UPLOAD_RE = /^\/uploads\/[a-zA-Z0-9._/-]+$/;

/**
 * Validate optional user-supplied media URLs (cook photos, rating photos).
 * Accepts strictly public `https://` URLs via `isSafeOutboundUrlSyntax`
 * (blocking `javascript:`, `data:`, `http:`, credentials, localhost, private
 * IPs, and cloud-metadata addresses) or safe site-relative `/uploads/...` paths.
 */
export function isSafeMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_PHOTO_URL_LENGTH) return false;
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("..")) return false;
    return SAFE_LOCAL_UPLOAD_RE.test(trimmed);
  }
  return isSafeOutboundUrlSyntax(trimmed);
}

const optionalNoteSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, MAX_NOTE_LENGTH) : null;
  });

const optionalPhotoUrlSchema = z
  .union([z.string(), z.null()])
  .optional()
  .refine(
    (val) => {
      if (val === undefined || val === null) return true;
      const trimmed = val.trim();
      if (!trimmed) return true;
      return isSafeMediaUrl(trimmed);
    },
    { message: "unsafe_media_url" },
  )
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed || null;
  });

const optionalCookedAtSchema = z
  .union([z.string(), z.date()])
  .optional()
  .refine(
    (val) => {
      if (val === undefined) return true;
      const ms = val instanceof Date ? val.getTime() : Date.parse(val);
      return Number.isFinite(ms);
    },
    { message: "invalid_cooked_at" },
  )
  .transform((val) => {
    if (val === undefined) return undefined;
    return val instanceof Date ? val : new Date(val);
  });

export const cookLogInputSchema = z.object({
  recipeSlug: z.string().trim().min(1).max(120),
  variationSlug: z.string().trim().min(1).max(120),
  titleFa: z.string().trim().min(1).max(200),
  titleEn: z.string().trim().max(200).optional().default(""),
  variationFa: z.string().trim().max(200).optional().default(""),
  variationEn: z.string().trim().max(200).optional().default(""),
  vertical: z.string().trim().min(1).max(60).optional().default("cooking"),
  note: optionalNoteSchema,
  photoUrl: optionalPhotoUrlSchema,
  cookedAt: optionalCookedAtSchema,
});

export const cookLogBatchSchema = z.object({
  entries: z.array(cookLogInputSchema).max(MAX_SYNC_ITEMS),
});

export const cookLogPatchSchema = z.object({
  id: z.string().trim().min(1).max(64),
  note: optionalNoteSchema,
  photoUrl: optionalPhotoUrlSchema,
});

export type CookLogInput = z.input<typeof cookLogInputSchema>;

export type CookLogRecord = {
  id: string;
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn: string;
  variationFa: string;
  variationEn: string;
  vertical: string;
  note: string | null;
  photoUrl: string | null;
  cookedAt: string;
  createdAt: string;
};

export type PublicRecentCook = {
  id: string;
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn: string;
  variationFa: string;
  variationEn: string;
  vertical: string;
  cookedAt: string;
};

export type UserCookLogSummary = {
  totalCooks: number;
  uniqueRecipesCooked: number;
  uniqueWorldsCooked: number;
  currentWeekStreak: number;
  cookedThisWeek: number;
  badges: KitchenBadge[];
  recentCooks: PublicRecentCook[];
};

type RawCookLogRow = {
  id: string;
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn: string;
  variationFa: string;
  variationEn: string;
  vertical: string;
  note: string | null;
  photoUrl: string | null;
  cookedAt: Date;
  createdAt: Date;
};

function toRecord(row: RawCookLogRow): CookLogRecord {
  return {
    id: row.id,
    recipeSlug: row.recipeSlug,
    variationSlug: row.variationSlug,
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    variationFa: row.variationFa,
    variationEn: row.variationEn,
    vertical: row.vertical,
    note: row.note,
    photoUrl: row.photoUrl,
    cookedAt: row.cookedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listUserCookLogs(userId: string, limit = 50): Promise<CookLogRecord[]> {
  const take = Math.max(1, Math.min(MAX_LIST_LIMIT, Math.floor(limit || 50)));
  const rows = await db.cookLog.findMany({
    where: { userId },
    orderBy: { cookedAt: "desc" },
    take,
  });
  return rows.map(toRecord);
}

/**
 * Record a completed cook for `userId`.
 * Rapid identical clicks for the same `(userId, recipeSlug, variationSlug)` within
 * a 5-minute window update the existing entry rather than creating duplicates.
 */
export async function recordUserCookLog(
  userId: string,
  input: CookLogInput,
): Promise<CookLogRecord> {
  const data = cookLogInputSchema.parse(input);
  const cookedAt = data.cookedAt ?? new Date();
  const windowStart = new Date(cookedAt.getTime() - COOK_DEDUPE_WINDOW_MS);
  const windowEnd = new Date(cookedAt.getTime() + COOK_DEDUPE_WINDOW_MS);

  const existing = await db.cookLog.findFirst({
    where: {
      userId,
      recipeSlug: data.recipeSlug,
      variationSlug: data.variationSlug,
      cookedAt: { gte: windowStart, lte: windowEnd },
    },
    orderBy: { cookedAt: "desc" },
  });

  if (existing) {
    const updated = await db.cookLog.update({
      where: { id: existing.id },
      data: {
        titleFa: data.titleFa,
        titleEn: data.titleEn || existing.titleEn,
        variationFa: data.variationFa || existing.variationFa,
        variationEn: data.variationEn || existing.variationEn,
        vertical: data.vertical || existing.vertical,
        cookedAt: cookedAt.getTime() > existing.cookedAt.getTime() ? cookedAt : existing.cookedAt,
        ...(data.note !== undefined ? { note: data.note } : {}),
        ...(data.photoUrl !== undefined ? { photoUrl: data.photoUrl } : {}),
      },
    });
    return toRecord(updated);
  }

  const created = await db.cookLog.create({
    data: {
      userId,
      recipeSlug: data.recipeSlug,
      variationSlug: data.variationSlug,
      titleFa: data.titleFa,
      titleEn: data.titleEn,
      variationFa: data.variationFa,
      variationEn: data.variationEn,
      vertical: data.vertical,
      note: data.note ?? null,
      photoUrl: data.photoUrl ?? null,
      cookedAt,
    },
  });
  return toRecord(created);
}

/**
 * Update `note` and/or `photoUrl` on a CookLog owned by `userId`.
 * Returns `null` if the entry does not exist or belongs to another user.
 */
export async function updateUserCookLog(
  userId: string,
  id: string,
  patch: { note?: string | null; photoUrl?: string | null },
): Promise<CookLogRecord | null> {
  const parsed = cookLogPatchSchema.parse({ id, ...patch });
  const existing = await db.cookLog.findFirst({
    where: { id: parsed.id, userId },
    select: { id: true },
  });
  if (!existing) return null;

  const updated = await db.cookLog.update({
    where: { id: existing.id },
    data: {
      ...(parsed.note !== undefined ? { note: parsed.note } : {}),
      ...(parsed.photoUrl !== undefined ? { photoUrl: parsed.photoUrl } : {}),
    },
  });
  return toRecord(updated);
}

/**
 * Idempotent bulk import for migrating `byte:kitchen-activity:v1` localStorage
 * cook logs into the user's cloud CookLog on sign-in.
 */
export async function syncUserCookLogs(
  userId: string,
  items: CookLogInput[],
): Promise<CookLogRecord[]> {
  const parsedItems = z.array(cookLogInputSchema).max(MAX_SYNC_ITEMS).parse(items);
  if (parsedItems.length === 0) {
    return listUserCookLogs(userId, MAX_SYNC_ITEMS);
  }

  const existing = await db.cookLog.findMany({
    where: { userId },
    orderBy: { cookedAt: "desc" },
    take: 200,
    select: {
      recipeSlug: true,
      variationSlug: true,
      cookedAt: true,
    },
  });

  const known: Array<{ recipeSlug: string; variationSlug: string; ms: number }> = existing.map(
    (row) => ({
      recipeSlug: row.recipeSlug,
      variationSlug: row.variationSlug,
      ms: row.cookedAt.getTime(),
    }),
  );

  const toCreate: Array<{
    userId: string;
    recipeSlug: string;
    variationSlug: string;
    titleFa: string;
    titleEn: string;
    variationFa: string;
    variationEn: string;
    vertical: string;
    note: string | null;
    photoUrl: string | null;
    cookedAt: Date;
  }> = [];

  for (const item of parsedItems) {
    const cookedAt = item.cookedAt ?? new Date();
    const ms = cookedAt.getTime();
    const isDuplicate = known.some(
      (k) =>
        k.recipeSlug === item.recipeSlug &&
        k.variationSlug === item.variationSlug &&
        Math.abs(k.ms - ms) < COOK_DEDUPE_WINDOW_MS,
    );
    if (isDuplicate) continue;

    known.push({
      recipeSlug: item.recipeSlug,
      variationSlug: item.variationSlug,
      ms,
    });
    toCreate.push({
      userId,
      recipeSlug: item.recipeSlug,
      variationSlug: item.variationSlug,
      titleFa: item.titleFa,
      titleEn: item.titleEn,
      variationFa: item.variationFa,
      variationEn: item.variationEn,
      vertical: item.vertical,
      note: item.note ?? null,
      photoUrl: item.photoUrl ?? null,
      cookedAt,
    });
  }

  if (toCreate.length > 0) {
    await db.cookLog.createMany({ data: toCreate });
  }

  return listUserCookLogs(userId, MAX_SYNC_ITEMS);
}

/**
 * Public cook count for a recipe family: counts distinct users (`userId`)
 * who have logged at least one cook of `recipeSlug`.
 */
export async function getRecipeCookCount(recipeSlug: string): Promise<number> {
  const clean = recipeSlug.trim();
  if (!clean) return 0;
  const groups = await db.cookLog.groupBy({
    by: ["userId"],
    where: { recipeSlug: clean },
  });
  return groups.length;
}

/**
 * Public kitchen milestones & recent cooked recipes for a user (used on
 * `/members/[username]`). Never exposes private notes, userId, or email.
 */
export async function getUserCookLogSummary(userId: string): Promise<UserCookLogSummary> {
  const rows = await db.cookLog.findMany({
    where: { userId },
    orderBy: { cookedAt: "desc" },
    take: 200,
    select: {
      id: true,
      recipeSlug: true,
      variationSlug: true,
      titleFa: true,
      titleEn: true,
      variationFa: true,
      variationEn: true,
      vertical: true,
      cookedAt: true,
    },
  });

  const cookedRecipes: CookedRecipeEntry[] = rows.map((row) => ({
    id: row.id,
    recipeSlug: row.recipeSlug,
    variationSlug: row.variationSlug,
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    variationFa: row.variationFa,
    variationEn: row.variationEn,
    vertical: row.vertical,
    cookedAt: row.cookedAt.toISOString(),
  }));

  const milestones = computeKitchenMilestones({
    cookedRecipes,
    recentTools: [],
    recentReads: [],
  });

  return {
    totalCooks: milestones.totalCooks,
    uniqueRecipesCooked: milestones.uniqueRecipesCooked,
    uniqueWorldsCooked: milestones.uniqueWorldsCooked,
    currentWeekStreak: milestones.currentWeekStreak,
    cookedThisWeek: milestones.cookedThisWeek,
    badges: milestones.badges,
    recentCooks: cookedRecipes.slice(0, 6).map((entry) => ({
      id: entry.id,
      recipeSlug: entry.recipeSlug,
      variationSlug: entry.variationSlug,
      titleFa: entry.titleFa,
      titleEn: entry.titleEn,
      variationFa: entry.variationFa,
      variationEn: entry.variationEn,
      vertical: entry.vertical,
      cookedAt: entry.cookedAt,
    })),
  };
}

/**
 * Resolve a public member's cook log summary by active `username` without
 * leaking internal user IDs into public member projections.
 */
export async function getUserCookLogSummaryByUsername(
  username: string,
): Promise<UserCookLogSummary | null> {
  const user = await db.user.findFirst({
    where: { username, isActive: true },
    select: { id: true },
  });
  if (!user) return null;
  return getUserCookLogSummary(user.id);
}
