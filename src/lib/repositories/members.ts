/**
 * BYTE CLUB — members repository (R5b Phase 4).
 *
 * The ONLY module that touches the Subscription + MembershipPlan tables
 * (project convention — cf. payments.ts which owns the Payment ledger).
 * API routes and pages never import db directly for membership.
 *
 * Invariants (owner spec + Phase 3 gating truth):
 *   - one ACTIVE membership per user → grant REFUSES when an active row
 *     already exists (the admin surface points at Extend instead)
 *   - "member" = status "active" AND (expiresAt NULL | expiresAt > now)
 *     — the same predicate as findActiveSubscription in payments.ts
 *   - expiry is evaluated at READ time: a row whose expiresAt is in the
 *     past REPORTS as "expired" on every surface (zero cron)
 *   - revoke = status → "cancelled" (updateMany guard, terminal rows
 *     never re-flip)
 *   - extend works on non-cancelled, non-lifetime rows; base = the later
 *     of the current expiry and now (an expired row re-activates from
 *     today, an active row stacks forward)
 */
import { db } from "@/lib/db";
import { canAcceptPayments } from "@/lib/payments";
import { isGatingEnabled } from "@/lib/settings";
import { createClubEntitlementSnapshot, getClubPolicy, getFeaturePolicy, type ClubPolicy } from "@/lib/club-policy";

export type SubscriptionStatus = "active" | "scheduled" | "expired" | "cancelled";

/** Narrow plan shape for the /club cards (ISR-safe, serializable). */
export interface PlanView {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  badgeFa: string | null;
  badgeEn: string | null;
  sortOrder: number;
  priceAmount: number;
  currency: string;
  interval: string;
  accessLevel: string;
  isActive: boolean;
  canPurchase?: boolean;
  saleBlockReason?: string | null;
  featuresFa: string[];
  featuresEn: string[];
}

/** Narrow membership shape for the /me + /club surfaces. */
export interface MembershipView {
  planSlug: string;
  planNameFa: string;
  planNameEn: string;
  accessLevel: string;
  status: SubscriptionStatus;
  source: string;
  startedAt: string;
  /** null = lifetime (no expiry) */
  expiresAt: string | null;
  daysLeft: number | null;
  scheduledPlanNameFa?: string | null;
  scheduledPlanNameEn?: string | null;
  scheduledStartsAt?: string | null;
}

function toPlanView(row: {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  badgeFa: string | null;
  badgeEn: string | null;
  sortOrder: number;
  priceAmount: number;
  currency: string;
  interval: string;
  accessLevel: string;
  isActive: boolean;
  featuresFa: unknown;
  featuresEn: unknown;
}): PlanView {
  return {
    id: row.id,
    slug: row.slug,
    nameFa: row.nameFa,
    nameEn: row.nameEn,
    descriptionFa: row.descriptionFa,
    descriptionEn: row.descriptionEn,
    badgeFa: row.badgeFa,
    badgeEn: row.badgeEn,
    sortOrder: row.sortOrder,
    priceAmount: row.priceAmount,
    currency: row.currency,
    interval: row.interval,
    accessLevel: row.accessLevel,
    isActive: row.isActive,
    featuresFa: Array.isArray(row.featuresFa) ? row.featuresFa.map(String) : [],
    featuresEn: Array.isArray(row.featuresEn) ? row.featuresEn.map(String) : [],
  };
}

/**
 * Read-time status honesty: a DB "active" row whose expiresAt already
 * passed reports as "expired" everywhere (the card, the admin table,
 * the club badge). The GATING path (findActiveSubscription) stays the
 * single access decision — this is only the display truth.
 */
function effectiveStatus(status: string, expiresAt: Date | null): SubscriptionStatus {
  if (status === "active" && expiresAt !== null && expiresAt.getTime() <= Date.now()) {
    return "expired";
  }
  return status as SubscriptionStatus;
}

/** Public catalog cards — purchase eligibility is evaluated separately below. */
export async function listActivePlans(): Promise<PlanView[]> {
  const [rows, { readiness, policy }] = await Promise.all([
    db.membershipPlan.findMany({
      where: { accessLevel: { in: ["club", "pro"] }, interval: { in: ["monthly", "yearly"] } },
      orderBy: [{ accessLevel: "asc" }, { sortOrder: "asc" }, { priceAmount: "asc" }],
    }),
    readClubLaunchReadinessWithPolicy(),
  ]);
  const gatewayReady = canAcceptPayments();
  return rows.map((row) => {
    const plan = toPlanView(row);
    return {
      ...plan,
      priceAmount: row.isActive ? row.priceAmount : 0,
      featuresFa: row.isActive ? plan.featuresFa : [],
      featuresEn: row.isActive ? plan.featuresEn : [],
      canPurchase: row.isActive && policy.salesOpen && gatewayReady && (row.accessLevel === "club" ? readiness.clubReady : row.accessLevel === "pro" && readiness.proReady),
      saleBlockReason: !row.isActive ? "plan_hidden_by_admin"
        : !policy.salesOpen ? "sales_closed_by_admin"
        : !gatewayReady ? "gateway_not_configured"
        : row.accessLevel === "club" && !readiness.clubReady ? "club_not_ready"
        : row.accessLevel === "pro" && !readiness.proReady ? "studio_not_ready"
        : null,
    };
  });
}

async function readClubLaunchReadinessWithPolicy(preloadedPolicy?: ClubPolicy) {
  const [clubDossiers, proDossiers, freeSamples, gatingEnabled, policy] = await Promise.all([
    db.article.count({ where: { published: true, accessLevel: "club" } }),
    db.article.count({ where: { published: true, accessLevel: "pro" } }),
    db.article.count({ where: { published: true, accessLevel: "public", isSample: true } }),
    isGatingEnabled(),
    preloadedPolicy ? Promise.resolve(preloadedPolicy) : getClubPolicy(),
  ]);
  const requiredLabTools = [
    "dough-temperature", "ice-water", "hydration-adjuster", "recipe-schedule",
    "nutrition-from-ingredients", "ingredient-yield", "beverage-batch", "syrup-dilution", "coffee-extraction",
  ];
  const labToolsReady = requiredLabTools.every((slug) => {
    const feature = policy.tools[slug];
    return feature?.status === "active" && feature.usageEnabled && feature.minAccessLevel === "club";
  });
  const labProductFeatures = ["private-notebook", "tool-presets", "meal-planner", "shopping-list", "learning-path"];
  // These named capabilities are not implemented yet. Policy activation by
  // itself must never count as evidence that a product feature exists.
  const implementedLabFeatures = new Set<string>();
  const labProductFeaturesReady = labProductFeatures.every((key) => {
    const feature = getFeaturePolicy(policy, key);
    return implementedLabFeatures.has(key) && feature.status === "active" && feature.usageEnabled && feature.minAccessLevel === "club";
  });
  const studioProductFeatures = ["formula-versioning", "scenario-comparison", "recipe-costing", "multi-component-projects", "production-exports"];
  const implementedStudioFeatures = new Set<string>();
  const studioProductFeaturesReady = studioProductFeatures.every((key) => {
    const feature = getFeaturePolicy(policy, key);
    return implementedStudioFeatures.has(key) && feature.status === "active" && feature.usageEnabled && feature.minAccessLevel === "pro";
  });
  const productionPolicy = getFeaturePolicy(policy, "production-workbench");
  const proToolsReady = productionPolicy.status === "active" && productionPolicy.usageEnabled && productionPolicy.minAccessLevel === "pro" && studioProductFeaturesReady;
  return {
    policy,
    readiness: {
      clubDossiers,
      proDossiers,
      freeSamples,
      gatingEnabled,
      proToolsReady,
      clubToolsReady: labToolsReady && labProductFeaturesReady,
      proFeaturesReady: studioProductFeaturesReady,
      clubReady: gatingEnabled && labToolsReady && labProductFeaturesReady && clubDossiers >= 6 && freeSamples >= 2,
      proReady: gatingEnabled && proToolsReady && proDossiers >= 2,
    },
  };
}

/** Minimum public launch checklist from the product plan. */
export async function getClubLaunchReadiness(preloadedPolicy?: ClubPolicy) {
  return (await readClubLaunchReadinessWithPolicy(preloadedPolicy)).readiness;
}

/** Admin catalog includes inactive legacy lifetime and not-yet-launched Pro rows. */
export async function listPlansAdmin(): Promise<PlanView[]> {
  const rows = await db.membershipPlan.findMany({
    orderBy: [{ accessLevel: "asc" }, { sortOrder: "asc" }, { interval: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toPlanView);
}

/** A price row that the server currently permits customers to buy. */
export async function getSellablePlan(id: string) {
  const [row, policy] = await Promise.all([
    db.membershipPlan.findFirst({ where: { id, isActive: true } }),
    getClubPolicy(),
  ]);
  if (!row || !policy.salesOpen || !canAcceptPayments()) return null;
  const readiness = await getClubLaunchReadiness(policy);
  if (!readiness.gatingEnabled) return null;
  if (row.accessLevel === "pro" && !readiness.proReady) return null;
  if (row.accessLevel === "club" && !readiness.clubReady) return null;
  return { ...toPlanView(row), entitlementSnapshot: createClubEntitlementSnapshot(policy, row.accessLevel) };
}

export async function recordClubEvent(input: {
  userId?: string | null;
  event: "offer_view" | "checkout_start" | "payment_paid" | "content_access" | "renewal";
  tier?: string | null;
  planId?: string | null;
}) {
  await db.clubEvent.create({
    data: { userId: input.userId ?? null, event: input.event, tier: input.tier ?? null, planId: input.planId ?? null },
  });
}

export async function clubFunnelStats(since = new Date(Date.now() - 30 * 86_400_000)) {
  const rows = await db.clubEvent.groupBy({
    by: ["event", "tier"],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
  });
  return rows.map((row) => ({ event: row.event, tier: row.tier, count: row._count._all }));
}

/** Admin-only update endpoint uses this narrow operation and immutable audit history. */
export async function updatePlanForAdmin(input: {
  id: string;
  actorId: string;
  priceAmount: number;
  isActive: boolean;
  nameFa: string;
  nameEn: string;
  descriptionFa?: string;
  descriptionEn?: string;
  badgeFa?: string | null;
  badgeEn?: string | null;
  sortOrder?: number;
  featuresFa: string[];
  featuresEn: string[];
}): Promise<boolean> {
  const before = await db.membershipPlan.findUnique({ where: { id: input.id } });
  if (!before) return false;
  await db.$transaction([
    db.membershipPlan.update({
      where: { id: input.id },
      data: {
        priceAmount: input.priceAmount,
        isActive: input.isActive,
        nameFa: input.nameFa,
        nameEn: input.nameEn,
        descriptionFa: input.descriptionFa,
        descriptionEn: input.descriptionEn,
        badgeFa: input.badgeFa,
        badgeEn: input.badgeEn,
        sortOrder: input.sortOrder,
        featuresFa: input.featuresFa,
        featuresEn: input.featuresEn,
      },
    }),
    db.membershipAuditEvent.create({
      data: {
        actorId: input.actorId,
        action: "plan_updated",
        entityType: "membership_plan",
        entityId: input.id,
        beforeJson: { priceAmount: before.priceAmount, isActive: before.isActive, nameFa: before.nameFa, nameEn: before.nameEn, descriptionFa: before.descriptionFa, descriptionEn: before.descriptionEn, badgeFa: before.badgeFa, badgeEn: before.badgeEn, sortOrder: before.sortOrder, featuresFa: before.featuresFa, featuresEn: before.featuresEn },
        afterJson: { priceAmount: input.priceAmount, isActive: input.isActive, nameFa: input.nameFa, nameEn: input.nameEn, descriptionFa: input.descriptionFa ?? before.descriptionFa, descriptionEn: input.descriptionEn ?? before.descriptionEn, badgeFa: input.badgeFa === undefined ? before.badgeFa : input.badgeFa, badgeEn: input.badgeEn === undefined ? before.badgeEn : input.badgeEn, sortOrder: input.sortOrder ?? before.sortOrder, featuresFa: input.featuresFa, featuresEn: input.featuresEn },
      },
    }),
  ]);
  return true;
}

export async function listMembershipAudit(limit = 50) {
  const rows = await db.membershipAuditEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
    include: { actor: { select: { email: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    actorEmail: row.actor?.email ?? null,
    targetUserId: row.targetUserId,
    before: row.beforeJson,
    after: row.afterJson,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function recordMembershipAudit(input: {
  actorId: string;
  targetUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}) {
  await db.membershipAuditEvent.create({
    data: {
      actorId: input.actorId,
      targetUserId: input.targetUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      beforeJson: input.before as never,
      afterJson: input.after as never,
    },
  });
}

/** One membership lookup (latest row + plan) for /me + /club — 1 query. */
export async function getMembershipView(userId: string): Promise<MembershipView | null> {
  const now = Date.now();
  await db.subscription.updateMany({
    where: { userId, status: "scheduled", startedAt: { lte: new Date(now) } },
    data: { status: "active" },
  });
  const rows = await db.subscription.findMany({
    where: { userId, status: { in: ["active", "scheduled", "expired", "cancelled"] } },
    orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
    take: 20,
    include: { plan: true },
  });
  const current = rows.find((row) => row.status === "active" && (row.expiresAt === null || row.expiresAt.getTime() > now));
  const scheduled = rows.find((row) => row.status === "scheduled");
  const row = current ?? scheduled ?? rows[0];
  if (!row) return null;
  const expiresAt = row.expiresAt?.toISOString() ?? null;
  const daysLeft = row.expiresAt && row.status !== "expired" && row.status !== "cancelled"
    ? Math.max(0, Math.ceil((row.expiresAt.getTime() - now) / 86_400_000))
    : null;
  return {
    planSlug: row.plan.slug,
    planNameFa: row.plan.nameFa,
    planNameEn: row.plan.nameEn,
    accessLevel: row.plan.accessLevel,
    status: effectiveStatus(row.status, row.expiresAt),
    source: row.source,
    startedAt: row.startedAt.toISOString(),
    expiresAt,
    daysLeft,
    ...(current && scheduled ? {
      scheduledPlanNameFa: scheduled.plan.nameFa,
      scheduledPlanNameEn: scheduled.plan.nameEn,
      scheduledStartsAt: scheduled.startedAt.toISOString(),
    } : {}),
  };
}

/** Admin table row — user identity + plan + read-time status + days left. */
export interface AdminMemberRow {
  id: string;
  userEmail: string;
  userName: string | null;
  userRole: string;
  planSlug: string;
  planNameEn: string;
  accessLevel: string;
  status: SubscriptionStatus;
  source: string;
  startedAt: string;
  expiresAt: string | null;
  daysLeft: number | null;
}

/** Admin list — 1 query (capped 200, private-site scale precedent). */
export async function listMembershipsAdmin(): Promise<AdminMemberRow[]> {
  const rows = await db.subscription.findMany({
    orderBy: [{ createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      status: true,
      source: true,
      startedAt: true,
      expiresAt: true,
      user: { select: { email: true, name: true, role: true } },
      plan: { select: { slug: true, nameEn: true, accessLevel: true } },
    },
  });
  const now = Date.now();
  return rows.map((row) => {
    const status = effectiveStatus(row.status, row.expiresAt);
    const daysLeft =
      row.expiresAt !== null && status === "active"
        ? Math.max(0, Math.ceil((row.expiresAt.getTime() - now) / 86_400_000))
        : null;
    return {
      id: row.id,
      userEmail: row.user.email,
      userName: row.user.name,
      userRole: row.user.role,
      planSlug: row.plan.slug,
      planNameEn: row.plan.nameEn,
      accessLevel: row.plan.accessLevel,
      status,
      source: row.source,
      startedAt: row.startedAt.toISOString(),
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      daysLeft,
    };
  });
}

export interface MembershipStats {
  active: number;
  scheduled: number;
  expired: number;
  cancelled: number;
  total: number;
}

/** Effective counts — expiry computed at read time (same honesty rule). */
export async function membershipStats(): Promise<MembershipStats> {
  const rows = await db.subscription.findMany({
    select: { status: true, expiresAt: true },
  });
  const stats: MembershipStats = { active: 0, scheduled: 0, expired: 0, cancelled: 0, total: rows.length };
  for (const row of rows) {
    const status = effectiveStatus(row.status, row.expiresAt);
    stats[status] += 1;
  }
  return stats;
}

export type GrantResult =
  | { ok: true }
  | { ok: false; code: "already_active" | "bad_plan" | "bad_user" | "invalid_input" };

/**
 * Grant a manual membership. Refuses when the user already holds an
 * ACTIVE membership (schema comment: one membership per user) — the
 * admin surface offers Extend/Revoke for those instead.
 * days = null → lifetime (expiresAt NULL).
 */
export async function grantMembership(input: {
  userId: string;
  planId: string;
  days: number | null;
  actorId?: string;
}): Promise<GrantResult> {
  const policy = await getClubPolicy();
  return db.$transaction(async (tx) => {
    const [user, plan, existing] = await Promise.all([
      tx.user.findUnique({ where: { id: input.userId }, select: { id: true } }),
      tx.membershipPlan.findUnique({ where: { id: input.planId }, select: { id: true, accessLevel: true } }),
      tx.subscription.findFirst({
        where: { userId: input.userId, status: "active", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        select: { id: true },
      }),
    ]);
    if (!user) return { ok: false as const, code: "bad_user" as const };
    if (!plan) return { ok: false as const, code: "bad_plan" as const };
    if (existing) return { ok: false as const, code: "already_active" as const };
    const expiresAt = input.days === null ? null : new Date(Date.now() + input.days * 86_400_000);
    const entitlementSnapshot = createClubEntitlementSnapshot(policy, plan.accessLevel);
    const created = await tx.subscription.create({
      data: { userId: input.userId, planId: input.planId, status: "active", source: "manual", expiresAt, entitlementSnapshot },
      select: { id: true, status: true, startedAt: true, expiresAt: true },
    });
    if (input.actorId) await tx.membershipAuditEvent.create({ data: {
      actorId: input.actorId, targetUserId: input.userId, action: "manual_membership_granted",
      entityType: "subscription", entityId: created.id,
      beforeJson: { activeMembership: false },
      afterJson: { planId: input.planId, days: input.days, status: created.status, startedAt: created.startedAt.toISOString(), expiresAt: created.expiresAt?.toISOString() ?? null, entitlementSnapshot },
    } });
    return { ok: true as const };
  });
}

/** Revoke — guarded updateMany; revoking a cancelled row reports false. */
export async function revokeMembership(id: string, actorId?: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const before = await tx.subscription.findUnique({ where: { id }, select: { userId: true, planId: true, status: true, source: true, startedAt: true, expiresAt: true } });
    if (!before || before.status === "cancelled") return false;
    const res = await tx.subscription.updateMany({ where: { id, status: { not: "cancelled" } }, data: { status: "cancelled" } });
    if (res.count !== 1) return false;
    if (actorId) await tx.membershipAuditEvent.create({ data: {
      actorId, targetUserId: before.userId, action: "membership_revoked", entityType: "subscription", entityId: id,
      beforeJson: { planId: before.planId, status: before.status, source: before.source, startedAt: before.startedAt.toISOString(), expiresAt: before.expiresAt?.toISOString() ?? null },
      afterJson: { status: "cancelled" },
    } });
    return true;
  });
}

export type ExtendResult = { ok: true } | { ok: false; code: "not_extendable" };

/**
 * Extend by N days — only non-cancelled, non-lifetime rows. base = the
 * later of current expiry and now: extending an expired row re-activates
 * it from today; extending an active row stacks forward.
 */
export async function extendMembership(id: string, days: number, actorId?: string): Promise<ExtendResult> {
  return db.$transaction(async (tx) => {
    const row = await tx.subscription.findUnique({ where: { id }, select: { userId: true, planId: true, status: true, source: true, startedAt: true, expiresAt: true } });
    if (!row || row.status === "cancelled" || row.expiresAt === null) return { ok: false as const, code: "not_extendable" as const };
    const beforeExpiresAt = row.expiresAt;
    const base = beforeExpiresAt.getTime() > Date.now() ? beforeExpiresAt : new Date();
    const nextExpiresAt = new Date(base.getTime() + days * 86_400_000);
    const res = await tx.subscription.updateMany({ where: { id, status: { not: "cancelled" } }, data: { status: "active", expiresAt: nextExpiresAt } });
    if (res.count !== 1) return { ok: false as const, code: "not_extendable" as const };
    if (actorId) await tx.membershipAuditEvent.create({ data: {
      actorId, targetUserId: row.userId, action: "membership_extended", entityType: "subscription", entityId: id,
      beforeJson: { planId: row.planId, status: row.status, source: row.source, expiresAt: beforeExpiresAt.toISOString() },
      afterJson: { days, status: "active", expiresAt: nextExpiresAt.toISOString() },
    } });
    return { ok: true as const };
  });
}
