import { z } from "zod";
import { db } from "@/lib/db";
import { bumpMemoryCacheVersion, withMemoryCache } from "@/lib/memory-cache";
import {
  couponCodeSchema,
  couponKinds,
  couponScopes,
  evaluateCouponEligibility,
  normalizeCouponCode,
  type CouponCheckoutScope,
  type CouponInvalidReason,
  type CouponRecord,
  type CouponWriteInput,
} from "@/lib/coupons";

export const COUPONS_SETTING_KEY = "site_coupons_v1";
export const COUPON_USES_KEY_PREFIX = "coupon_uses:";

function couponUsesKey(code: string): string {
  return `${COUPON_USES_KEY_PREFIX}${normalizeCouponCode(code)}`;
}

function parseUsesCount(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

const storedCouponSchema = z.object({
  code: z.string().min(3).max(32),
  kind: z.enum(couponKinds),
  value: z.number().int().min(1),
  scope: z.enum(couponScopes).default("all"),
  labelFa: z.string().default(""),
  labelEn: z.string().default(""),
  minSubtotalToman: z.number().int().min(0).nullable().default(null),
  maxDiscountToman: z.number().int().min(1000).nullable().default(null),
  maxRedemptions: z.number().int().min(1).nullable().default(null),
  startsAt: z.string().nullable().default(null),
  endsAt: z.string().nullable().default(null),
  active: z.boolean().default(true),
  usedCount: z.number().int().min(0).default(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

function sortCoupons(items: CouponRecord[]): CouponRecord[] {
  return [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.code.localeCompare(b.code));
}

function parseStoredCoupons(raw: string | null | undefined): CouponRecord[] {
  if (!raw) return [];
  try {
    const parsedJson = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsedJson)) return [];
    const items: CouponRecord[] = [];
    for (const item of parsedJson) {
      const checked = storedCouponSchema.safeParse(item);
      if (checked.success) {
        items.push({
          ...checked.data,
          code: normalizeCouponCode(checked.data.code),
        });
      }
    }
    return sortCoupons(items);
  } catch {
    return [];
  }
}

async function loadCouponsFromDb(): Promise<CouponRecord[]> {
  try {
    const row = await db.setting.findUnique({
      where: { key: COUPONS_SETTING_KEY },
      select: { value: true },
    });
    return parseStoredCoupons(row?.value);
  } catch {
    return [];
  }
}

async function saveCouponsToDb(coupons: CouponRecord[]): Promise<void> {
  const sorted = sortCoupons(coupons);
  await db.setting.upsert({
    where: { key: COUPONS_SETTING_KEY },
    create: { key: COUPONS_SETTING_KEY, value: JSON.stringify(sorted) },
    update: { value: JSON.stringify(sorted) },
  });
  bumpMemoryCacheVersion();
}

async function loadCouponUseCounts(codes: string[]): Promise<Map<string, number>> {
  if (codes.length === 0) return new Map();
  try {
    const normalized = [...new Set(codes.map(normalizeCouponCode))];
    const rows = await db.setting.findMany({
      where: { key: { in: normalized.map(couponUsesKey) } },
      select: { key: true, value: true },
    });
    const map = new Map<string, number>();
    for (const row of rows) {
      if (!row.key.startsWith(COUPON_USES_KEY_PREFIX)) continue;
      const code = row.key.slice(COUPON_USES_KEY_PREFIX.length);
      map.set(code, parseUsesCount(row.value));
    }
    return map;
  } catch {
    return new Map();
  }
}

async function getLiveCouponUseCount(code: string): Promise<number> {
  try {
    const row = await db.setting.findUnique({
      where: { key: couponUsesKey(code) },
      select: { value: true },
    });
    return parseUsesCount(row?.value);
  } catch {
    return 0;
  }
}

export async function listAdminCoupons(): Promise<CouponRecord[]> {
  const coupons = await loadCouponsFromDb();
  if (coupons.length === 0) return [];
  const counts = await loadCouponUseCounts(coupons.map((c) => c.code));
  return coupons.map((coupon) => ({
    ...coupon,
    usedCount: counts.get(coupon.code) ?? coupon.usedCount ?? 0,
  }));
}

export async function createAdminCoupon(input: CouponWriteInput): Promise<CouponRecord> {
  const current = await loadCouponsFromDb();
  const code = normalizeCouponCode(input.code);
  if (current.some((c) => c.code === code)) {
    throw new Error("coupon_already_exists");
  }
  const nowIso = new Date().toISOString();
  const created: CouponRecord = {
    code,
    kind: input.kind,
    value: input.value,
    scope: input.scope,
    labelFa: input.labelFa.trim(),
    labelEn: input.labelEn.trim(),
    minSubtotalToman: input.minSubtotalToman ?? null,
    maxDiscountToman: input.maxDiscountToman ?? null,
    maxRedemptions: input.maxRedemptions ?? null,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    active: input.active,
    usedCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await saveCouponsToDb([...current, created]);
  return created;
}

export async function updateAdminCoupon(
  originalCode: string,
  input: CouponWriteInput,
): Promise<CouponRecord | null> {
  const current = await loadCouponsFromDb();
  const targetCode = normalizeCouponCode(originalCode);
  const index = current.findIndex((c) => c.code === targetCode);
  if (index === -1) return null;

  const nextCode = normalizeCouponCode(input.code);
  if (nextCode !== targetCode && current.some((c) => c.code === nextCode)) {
    throw new Error("coupon_already_exists");
  }

  const existing = current[index];
  const updated: CouponRecord = {
    ...existing,
    code: nextCode,
    kind: input.kind,
    value: input.value,
    scope: input.scope,
    labelFa: input.labelFa.trim(),
    labelEn: input.labelEn.trim(),
    minSubtotalToman: input.minSubtotalToman ?? null,
    maxDiscountToman: input.maxDiscountToman ?? null,
    maxRedemptions: input.maxRedemptions ?? null,
    startsAt: input.startsAt ?? null,
    endsAt: input.endsAt ?? null,
    active: input.active,
    updatedAt: new Date().toISOString(),
  };

  const next = [...current];
  next[index] = updated;
  await saveCouponsToDb(next);

  const liveUses = await getLiveCouponUseCount(nextCode);
  return {
    ...updated,
    usedCount: liveUses,
  };
}

export async function deleteAdminCoupon(rawCode: string): Promise<boolean> {
  const targetCode = normalizeCouponCode(rawCode);
  const current = await loadCouponsFromDb();
  const next = current.filter((c) => c.code !== targetCode);
  if (next.length === current.length) return false;
  await saveCouponsToDb(next);
  await db.setting.deleteMany({ where: { key: couponUsesKey(targetCode) } }).catch(() => undefined);
  return true;
}

export interface ValidateCouponServerResult {
  valid: boolean;
  coupon?: CouponRecord;
  discountToman: bigint;
  labelFa: string;
  labelEn: string;
  reason?: CouponInvalidReason;
}

/** Validate a coupon code against live usage counters without touching the L1 cache. */
export async function validateCouponForCheckout(input: {
  code: string;
  scope: CouponCheckoutScope;
  subtotalToman: bigint;
  nowMs?: number;
}): Promise<ValidateCouponServerResult> {
  const parsedCode = couponCodeSchema.safeParse(input.code);
  if (!parsedCode.success) {
    return {
      valid: false,
      discountToman: BigInt(0),
      labelFa: "",
      labelEn: "",
      reason: "invalid_code",
    };
  }
  const normalizedCode = parsedCode.data;
  const coupons = await withMemoryCache("site:coupons:v1", 60_000, loadCouponsFromDb);
  const coupon = coupons.find((c) => c.code === normalizedCode);
  if (!coupon) {
    return {
      valid: false,
      discountToman: BigInt(0),
      labelFa: "",
      labelEn: "",
      reason: "not_found",
    };
  }
  const liveUses = await getLiveCouponUseCount(normalizedCode);
  const evaluation = evaluateCouponEligibility(coupon, {
    scope: input.scope,
    subtotalToman: input.subtotalToman,
    usedCount: liveUses,
    nowMs: input.nowMs,
  });
  return {
    ...evaluation,
    coupon: { ...coupon, usedCount: liveUses },
  };
}

type RawSqlExecutor = Pick<typeof db, "$executeRaw">;

/**
 * Atomically increment a coupon's redemption counter (`coupon_uses:${code}`)
 * with an optional maxRedemptions cap. Never wipes global L1 cache.
 */
export async function tryIncrementCouponRedemption(
  rawCode: string,
  maxRedemptions: number | null,
  executor: RawSqlExecutor = db,
): Promise<boolean> {
  const key = couponUsesKey(rawCode);
  if (maxRedemptions == null) {
    await executor.$executeRaw`
      INSERT INTO "Setting" (key, value, "updatedAt")
      VALUES (${key}, '1', NOW())
      ON CONFLICT (key) DO UPDATE
      SET value = ((COALESCE(NULLIF("Setting".value, ''), '0'))::bigint + 1)::text,
          "updatedAt" = NOW()
    `;
    return true;
  }

  const limit = Math.max(0, Math.floor(maxRedemptions));
  if (limit === 0) return false;

  const affected = await executor.$executeRaw`
    INSERT INTO "Setting" (key, value, "updatedAt")
    VALUES (${key}, '1', NOW())
    ON CONFLICT (key) DO UPDATE
    SET value = ((COALESCE(NULLIF("Setting".value, ''), '0'))::bigint + 1)::text,
        "updatedAt" = NOW()
    WHERE (COALESCE(NULLIF("Setting".value, ''), '0'))::bigint < ${limit}
  `;
  return affected > 0;
}
