import "server-only";

import { cache } from "react";
import { z } from "zod";
import { CALCULATORS, getCalculatorCategoryKey } from "@/lib/tools/calculator-registry";
import { db } from "@/lib/db";

export const CLUB_POLICY_KEY = "byteclub_policy_current_v1";
export const CLUB_POLICY_DRAFT_KEY = "byteclub_policy_draft_v1";
export const CLUB_TIERS = ["public", "club", "pro"] as const;
export type ClubTier = (typeof CLUB_TIERS)[number];
export type ClubFeatureStatus = "active" | "soon" | "disabled";

const tierSchema = z.enum(CLUB_TIERS);
const featureStatusSchema = z.enum(["active", "soon", "disabled"]);

export const ClubFeaturePolicySchema = z.object({
  minAccessLevel: tierSchema,
  status: featureStatusSchema,
  showInHub: z.boolean(),
  showOnRecipe: z.boolean(),
  usageEnabled: z.boolean(),
  lockMessageFa: z.string().max(240),
  lockMessageEn: z.string().max(240),
  ctaFa: z.string().max(100),
  ctaEn: z.string().max(100),
}).strict();

export type ClubFeaturePolicy = z.infer<typeof ClubFeaturePolicySchema>;

const policyConfigSchema = z.object({
  salesOpen: z.boolean(),
  savedFormulaLimit: z.number().int().min(1).max(100),
  savedToolPresetLimit: z.number().int().min(1).max(100).default(20),
  notebookEntryLimit: z.number().int().min(1).max(5_000).default(500),
  notebookPhotoLimitPerEntry: z.number().int().min(1).max(20).default(5),
  notebookStorageBytes: z.number().int().min(10_000_000).max(10_000_000_000).default(1_000_000_000),
  notebookPhotoMaxBytes: z.number().int().min(250_000).max(10_000_000).default(10_000_000),
  notebookPhotoMaxDimension: z.number().int().min(256).max(4_096).default(2_048),
  tools: z.record(z.string().min(1).max(80), ClubFeaturePolicySchema),
  features: z.record(z.string().min(1).max(80), ClubFeaturePolicySchema),
}).strict();

export type ClubPolicyConfig = z.infer<typeof policyConfigSchema>;

const versionedPolicySchema = policyConfigSchema.extend({
  schemaVersion: z.literal(1),
  revision: z.number().int().nonnegative(),
  updatedAt: z.string().datetime().nullable(),
});

export type ClubPolicy = z.infer<typeof versionedPolicySchema>;

const entitlementSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  policyRevision: z.number().int().nonnegative(),
  accessLevel: tierSchema,
  tools: z.array(z.string().min(1).max(80)).max(250),
  features: z.array(z.string().min(1).max(80)).max(250),
}).strict();

export type ClubEntitlementSnapshot = z.infer<typeof entitlementSnapshotSchema>;

export const CLUB_FEATURES = [
  {
    key: "production-workbench",
    nameFa: "کارگاه تولید و هزینه",
    nameEn: "Production & costing workshop",
    defaultTier: "pro" as const,
    showInHub: true,
    showOnRecipe: false,
  },
  {
    key: "saved-formulas",
    nameFa: "ذخیرهٔ فرمول‌های فعلی",
    nameEn: "Existing saved formulas",
    defaultTier: "public" as const,
    showInHub: false,
    showOnRecipe: false,
  },
  // Planned LAB/Studio features are present in the policy catalog so the
  // owner can review rollout, but default to Coming Soon and cannot be used.
  ...[
    ["private-notebook", "دفترچهٔ خصوصی", "Private notebook", "club"],
    ["tool-presets", "تنظیمات ذخیره‌شدهٔ ابزار", "Saved tool presets", "club"],
    ["meal-planner", "برنامه‌ریز چندغذا", "Multi-dish planner", "club"],
    ["shopping-list", "فهرست خرید", "Shopping list", "club"],
    ["learning-path", "مسیر یادگیری", "Learning paths", "club"],
    ["formula-versioning", "نسخه‌بندی فرمول", "Formula versioning", "pro"],
    ["scenario-comparison", "مقایسهٔ سناریوها", "Scenario comparison", "pro"],
    ["recipe-costing", "هزینهٔ دستور و بازده", "Recipe costing & yield", "pro"],
    ["multi-component-projects", "پروژه‌های چندجزئی", "Multi-component projects", "pro"],
    ["production-exports", "خروجی برگهٔ تولید", "Production sheet exports", "pro"],
  ].map(([key, nameFa, nameEn, defaultTier]) => ({
    key: key as string,
    nameFa: nameFa as string,
    nameEn: nameEn as string,
    defaultTier: defaultTier as ClubTier,
    showInHub: false,
    showOnRecipe: false,
    defaultStatus: "soon" as ClubFeatureStatus,
  })),
] as const;

const LAB_TOOL_SLUGS = new Set([
  "dough-temperature",
  "ice-water",
  "hydration-adjuster",
  "recipe-schedule",
  "nutrition-from-ingredients",
  "ingredient-yield",
  "beverage-batch",
  "syrup-dilution",
  "coffee-extraction",
]);

function tierCopy(tier: ClubTier) {
  if (tier === "pro") return { lockMessageFa: "این قابلیت برای استودیوی بایت است.", lockMessageEn: "This feature is part of BYTE STUDIO.", ctaFa: "آشنایی با عضویت", ctaEn: "Explore membership" };
  if (tier === "club") return { lockMessageFa: "این قابلیت برای آزمایشگاه بایت است.", lockMessageEn: "This feature is part of BYTE LAB.", ctaFa: "آشنایی با عضویت", ctaEn: "Explore membership" };
  return { lockMessageFa: "این قابلیت فعلاً در دسترس نیست.", lockMessageEn: "This feature is currently unavailable.", ctaFa: "", ctaEn: "" };
}

function initialFeaturePolicy(tier: ClubTier, status: ClubFeatureStatus, shown: boolean): ClubFeaturePolicy {
  return {
    minAccessLevel: tier,
    status,
    showInHub: shown,
    showOnRecipe: false,
    usageEnabled: status === "active",
    ...tierCopy(tier),
  };
}

export function createInitialClubPolicy(): ClubPolicy {
  const tools = Object.fromEntries(CALCULATORS.map((tool) => {
    const tier: ClubTier = LAB_TOOL_SLUGS.has(tool.slug) ? "club" : "public";
    const status: ClubFeatureStatus = tool.status === "live" ? "active" : "soon";
    return [tool.slug, {
      ...initialFeaturePolicy(tier, status, true),
      showOnRecipe: true,
      usageEnabled: status === "active",
    } satisfies ClubFeaturePolicy];
  }));
  const features = Object.fromEntries(CLUB_FEATURES.map((feature) => [
    feature.key,
    {
      ...initialFeaturePolicy(feature.defaultTier, "defaultStatus" in feature ? feature.defaultStatus : "active", feature.showInHub),
      showOnRecipe: feature.showOnRecipe,
    } satisfies ClubFeaturePolicy,
  ]));
  return {
    schemaVersion: 1,
    revision: 0,
    updatedAt: null,
    salesOpen: false,
    savedFormulaLimit: 24,
    savedToolPresetLimit: 20,
    notebookEntryLimit: 500,
    notebookPhotoLimitPerEntry: 5,
    notebookStorageBytes: 1_000_000_000,
    notebookPhotoMaxBytes: 10_000_000,
    notebookPhotoMaxDimension: 2_048,
    tools,
    features,
  };
}

function createFailClosedPolicy(revision = 0): ClubPolicy {
  const policy = createInitialClubPolicy();
  const lock = (p: ClubFeaturePolicy): ClubFeaturePolicy => ({
    ...p,
    minAccessLevel: "pro",
    status: "disabled",
    usageEnabled: false,
    ...tierCopy("pro"),
  });
  return {
    ...policy,
    revision,
    salesOpen: false,
    tools: Object.fromEntries(Object.entries(policy.tools).map(([key, value]) => [key, lock(value)])),
    features: Object.fromEntries(Object.entries(policy.features).map(([key, value]) => [key, lock(value)])),
  };
}

function parsePolicy(raw: string | null): { policy: ClubPolicy; invalid: boolean } {
  if (raw === null) return { policy: createInitialClubPolicy(), invalid: false };
  try {
    const parsed = versionedPolicySchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return { policy: createFailClosedPolicy(), invalid: true };
    const config = policyConfigSchema.safeParse({
      salesOpen: parsed.data.salesOpen,
      savedFormulaLimit: parsed.data.savedFormulaLimit,
      savedToolPresetLimit: parsed.data.savedToolPresetLimit,
      notebookEntryLimit: parsed.data.notebookEntryLimit,
      notebookPhotoLimitPerEntry: parsed.data.notebookPhotoLimitPerEntry,
      notebookStorageBytes: parsed.data.notebookStorageBytes,
      notebookPhotoMaxBytes: parsed.data.notebookPhotoMaxBytes,
      notebookPhotoMaxDimension: parsed.data.notebookPhotoMaxDimension,
      tools: parsed.data.tools,
      features: parsed.data.features,
    });
    if (!config.success) return { policy: createFailClosedPolicy(parsed.data.revision), invalid: true };
    const expectedTools = new Set(CALCULATORS.map((tool) => tool.slug));
    const expectedFeatures = new Set(CLUB_FEATURES.map((feature) => feature.key));
    if (
      Object.keys(config.data.tools).some((key) => !expectedTools.has(key)) ||
      Object.keys(config.data.features).some((key) => !expectedFeatures.has(key))
    ) return { policy: createFailClosedPolicy(parsed.data.revision), invalid: true };

    // Newly introduced features stay disabled until the admin explicitly
    // reviews and publishes them; existing entries keep their saved policy.
    const failClosed = createFailClosedPolicy(parsed.data.revision);
    return {
      policy: {
        ...parsed.data,
        tools: { ...failClosed.tools, ...config.data.tools },
        features: { ...failClosed.features, ...config.data.features },
      },
      invalid: false,
    };
  } catch {
    return { policy: createFailClosedPolicy(), invalid: true };
  }
}

export function accessLevelAtLeast(actual: string, required: ClubTier): boolean {
  const rank: Record<ClubTier, number> = { public: 0, club: 1, pro: 2 };
  if (!(actual in rank)) return false;
  return rank[actual as ClubTier] >= rank[required];
}

export function createClubEntitlementSnapshot(policy: ClubPolicy, accessLevel: string): ClubEntitlementSnapshot {
  const tier: ClubTier = CLUB_TIERS.includes(accessLevel as ClubTier) ? accessLevel as ClubTier : "public";
  return {
    schemaVersion: 1,
    policyRevision: policy.revision,
    accessLevel: tier,
    tools: Object.entries(policy.tools)
      .filter(([, feature]) => feature.status === "active" && feature.usageEnabled && accessLevelAtLeast(tier, feature.minAccessLevel))
      .map(([key]) => key),
    features: Object.entries(policy.features)
      .filter(([, feature]) => feature.status === "active" && feature.usageEnabled && accessLevelAtLeast(tier, feature.minAccessLevel))
      .map(([key]) => key),
  };
}

type EntitlementScope = { type: "tool" | "feature"; key: string };

export function canUseClubFeature(
  policy: ClubFeaturePolicy | undefined,
  accessLevel: string,
  snapshot?: unknown,
  scope?: EntitlementScope,
): boolean {
  if (!policy || policy.status !== "active" || !policy.usageEnabled) return false;
  if (accessLevelAtLeast(accessLevel, policy.minAccessLevel)) return true;
  if (!scope) return false;
  const saved = entitlementSnapshotSchema.safeParse(snapshot);
  if (!saved.success || !accessLevelAtLeast(accessLevel, saved.data.accessLevel)) return false;
  const granted = scope.type === "tool" ? saved.data.tools : saved.data.features;
  return granted.includes(scope.key);
}

async function getClubPolicyStateUncached() {
  const row = await db.setting.findUnique({ where: { key: CLUB_POLICY_KEY }, select: { value: true } });
  const parsed = parsePolicy(row?.value ?? null);
  return { ...parsed, source: row ? "database" as const : "defaults" as const };
}

export const getClubPolicyState = cache(getClubPolicyStateUncached);

export async function getClubPolicy() {
  return (await getClubPolicyState()).policy;
}

export async function getAdminClubPolicyBundle() {
  const [activeRow, draftRow, auditRows] = await Promise.all([
    db.setting.findUnique({ where: { key: CLUB_POLICY_KEY }, select: { value: true } }),
    db.setting.findUnique({ where: { key: CLUB_POLICY_DRAFT_KEY }, select: { value: true } }),
    db.membershipAuditEvent.findMany({
      where: { entityType: "club_policy", action: "club_policy_published" },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, actorId: true, entityId: true, beforeJson: true, afterJson: true, createdAt: true },
    }),
  ]);
  const active = parsePolicy(activeRow?.value ?? null);
  const draft = draftRow ? parsePolicy(draftRow.value) : null;
  const catalog = [
    ...CALCULATORS.map((tool) => ({
      key: tool.slug,
      type: "tool" as const,
      nameFa: tool.nameFa,
      nameEn: tool.nameEn,
      vertical: tool.vertical,
      category: getCalculatorCategoryKey(tool),
      status: tool.status,
    })),
    ...CLUB_FEATURES.map((feature) => ({
      key: feature.key,
      type: "feature" as const,
      nameFa: feature.nameFa,
      nameEn: feature.nameEn,
      vertical: "",
      category: "capability",
      status: "live" as const,
    })),
  ];
  return {
    current: active.policy,
    draft: draft?.policy ?? null,
    invalidStoredPolicy: active.invalid || Boolean(draft?.invalid),
    source: activeRow ? "database" as const : "defaults" as const,
    catalog,
    history: auditRows.map((row) => ({
      id: row.id,
      revision: Number(row.entityId?.replace(/^revision:/, "")) || 0,
      actorId: row.actorId,
      before: row.beforeJson,
      after: row.afterJson,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

function validateConfig(config: unknown): ClubPolicyConfig {
  const source = config as Partial<ClubPolicyConfig> | null;
  const parsed = policyConfigSchema.parse({
    salesOpen: source?.salesOpen,
    savedFormulaLimit: source?.savedFormulaLimit,
    savedToolPresetLimit: source?.savedToolPresetLimit,
    notebookEntryLimit: source?.notebookEntryLimit,
    notebookPhotoLimitPerEntry: source?.notebookPhotoLimitPerEntry,
    notebookStorageBytes: source?.notebookStorageBytes,
    notebookPhotoMaxBytes: source?.notebookPhotoMaxBytes,
    notebookPhotoMaxDimension: source?.notebookPhotoMaxDimension,
    tools: source?.tools,
    features: source?.features,
  });
  const expectedTools = new Set(CALCULATORS.map((tool) => tool.slug));
  const expectedFeatures = new Set(CLUB_FEATURES.map((feature) => feature.key));
  if (
    Object.keys(parsed.tools).length !== expectedTools.size ||
    Object.keys(parsed.features).length !== expectedFeatures.size ||
    Object.keys(parsed.tools).some((key) => !expectedTools.has(key)) ||
    Object.keys(parsed.features).some((key) => !expectedFeatures.has(key))
  ) throw new Error("invalid_feature_catalog");
  return parsed;
}

export async function saveClubPolicyDraft(actorId: string, expectedRevision: number, config: unknown) {
  const clean = validateConfig(config);
  return db.$transaction(async (tx) => {
    const activeRow = await tx.setting.findUnique({ where: { key: CLUB_POLICY_KEY }, select: { value: true } });
    const active = parsePolicy(activeRow?.value ?? null).policy;
    if (active.revision !== expectedRevision) throw new Error("club_policy_conflict");
    const value = JSON.stringify({ ...clean, schemaVersion: 1, revision: active.revision, updatedAt: active.updatedAt });
    await tx.setting.upsert({ where: { key: CLUB_POLICY_DRAFT_KEY }, create: { key: CLUB_POLICY_DRAFT_KEY, value }, update: { value } });
    await tx.membershipAuditEvent.create({
      data: {
        actorId,
        action: "club_policy_draft_saved",
        entityType: "club_policy",
        entityId: `draft:${active.revision}`,
        afterJson: clean,
      },
    });
    return { ok: true as const, revision: active.revision };
  }, { isolationLevel: "Serializable" });
}

export async function publishClubPolicyDraft(actorId: string, expectedRevision: number) {
  return db.$transaction(async (tx) => {
    const [activeRow, draftRow] = await Promise.all([
      tx.setting.findUnique({ where: { key: CLUB_POLICY_KEY }, select: { value: true } }),
      tx.setting.findUnique({ where: { key: CLUB_POLICY_DRAFT_KEY }, select: { value: true } }),
    ]);
    const current = parsePolicy(activeRow?.value ?? null).policy;
    if (current.revision !== expectedRevision) throw new Error("club_policy_conflict");
    if (!draftRow) throw new Error("club_policy_draft_missing");
    const draft = parsePolicy(draftRow.value);
    if (draft.invalid) throw new Error("club_policy_draft_invalid");
    const config = validateConfig(draft.policy);
    const next: ClubPolicy = {
      ...config,
      schemaVersion: 1,
      revision: current.revision + 1,
      updatedAt: new Date().toISOString(),
    };
    const value = JSON.stringify(next);
    await tx.setting.upsert({ where: { key: CLUB_POLICY_KEY }, create: { key: CLUB_POLICY_KEY, value }, update: { value } });
    await tx.setting.deleteMany({ where: { key: CLUB_POLICY_DRAFT_KEY } });
    await tx.membershipAuditEvent.create({
      data: {
        actorId,
        action: "club_policy_published",
        entityType: "club_policy",
        entityId: `revision:${next.revision}`,
        beforeJson: current,
        afterJson: next,
      },
    });
    return { ok: true as const, revision: next.revision };
  }, { isolationLevel: "Serializable" });
}

export async function rollbackClubPolicy(actorId: string, expectedRevision: number, targetRevision: number) {
  return db.$transaction(async (tx) => {
    const activeRow = await tx.setting.findUnique({ where: { key: CLUB_POLICY_KEY }, select: { value: true } });
    const current = parsePolicy(activeRow?.value ?? null).policy;
    if (current.revision !== expectedRevision) throw new Error("club_policy_conflict");
    const targetRow = await tx.membershipAuditEvent.findFirst({
      where: { entityType: "club_policy", action: "club_policy_published", entityId: `revision:${targetRevision}` },
      select: { afterJson: true },
    });
    const target = targetRow?.afterJson ? versionedPolicySchema.safeParse(targetRow.afterJson) : null;
    if (!target?.success) throw new Error("club_policy_revision_missing");
    const next: ClubPolicy = {
      ...validateConfig(target.data),
      schemaVersion: 1,
      revision: current.revision + 1,
      updatedAt: new Date().toISOString(),
    };
    const value = JSON.stringify(next);
    await tx.setting.upsert({ where: { key: CLUB_POLICY_KEY }, create: { key: CLUB_POLICY_KEY, value }, update: { value } });
    await tx.setting.deleteMany({ where: { key: CLUB_POLICY_DRAFT_KEY } });
    await tx.membershipAuditEvent.create({
      data: {
        actorId,
        action: "club_policy_published",
        entityType: "club_policy",
        entityId: `revision:${next.revision}`,
        beforeJson: current,
        afterJson: next,
      },
    });
    return { ok: true as const, revision: next.revision };
  }, { isolationLevel: "Serializable" });
}

export function getToolPolicy(policy: ClubPolicy, slug: string): ClubFeaturePolicy {
  return policy.tools[slug] ?? {
    ...initialFeaturePolicy("pro", "disabled", false),
    usageEnabled: false,
  };
}

export function canUseTool(policy: ClubPolicy, slug: string, accessLevel: string, snapshot?: unknown): boolean {
  return canUseClubFeature(policy.tools[slug], accessLevel, snapshot, { type: "tool", key: slug });
}

export function getFeaturePolicy(policy: ClubPolicy, key: string): ClubFeaturePolicy {
  return policy.features[key] ?? {
    ...initialFeaturePolicy("pro", "disabled", false),
    usageEnabled: false,
  };
}

export function isClubPolicyConfig(value: unknown): value is ClubPolicyConfig {
  return policyConfigSchema.safeParse(value).success;
}
