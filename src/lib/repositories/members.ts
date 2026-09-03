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

export type SubscriptionStatus = "active" | "expired" | "cancelled";

/** Narrow plan shape for the /club cards (ISR-safe, serializable). */
export interface PlanView {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  priceAmount: number;
  currency: string;
  interval: string;
  featuresFa: string[];
  featuresEn: string[];
}

/** Narrow membership shape for the /me + /club surfaces. */
export interface MembershipView {
  planSlug: string;
  planNameFa: string;
  planNameEn: string;
  status: SubscriptionStatus;
  source: string;
  startedAt: string;
  /** null = lifetime (no expiry) */
  expiresAt: string | null;
}

function toPlanView(row: {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  priceAmount: number;
  currency: string;
  interval: string;
  featuresFa: unknown;
  featuresEn: unknown;
}): PlanView {
  return {
    id: row.id,
    slug: row.slug,
    nameFa: row.nameFa,
    nameEn: row.nameEn,
    priceAmount: row.priceAmount,
    currency: row.currency,
    interval: row.interval,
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

/** Public plan cards — 1 query, ordered cheapest → lifetime. */
export async function listActivePlans(): Promise<PlanView[]> {
  const rows = await db.membershipPlan.findMany({
    where: { isActive: true },
    orderBy: [{ priceAmount: "asc" }],
  });
  return rows.map(toPlanView);
}

/** One membership lookup (latest row + plan) for /me + /club — 1 query. */
export async function getMembershipView(userId: string): Promise<MembershipView | null> {
  const row = await db.subscription.findFirst({
    where: { userId },
    orderBy: [{ createdAt: "desc" }],
    include: { plan: true },
  });
  if (!row) return null;
  return {
    planSlug: row.plan.slug,
    planNameFa: row.plan.nameFa,
    planNameEn: row.plan.nameEn,
    status: effectiveStatus(row.status, row.expiresAt),
    source: row.source,
    startedAt: row.startedAt.toISOString(),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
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
    include: {
      user: { select: { email: true, name: true, role: true } },
      plan: { select: { slug: true, nameEn: true } },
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
  expired: number;
  cancelled: number;
  total: number;
}

/** Effective counts — expiry computed at read time (same honesty rule). */
export async function membershipStats(): Promise<MembershipStats> {
  const rows = await db.subscription.findMany({
    select: { status: true, expiresAt: true },
  });
  const stats: MembershipStats = { active: 0, expired: 0, cancelled: 0, total: rows.length };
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
}): Promise<GrantResult> {
  const user = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true },
  });
  if (!user) return { ok: false, code: "bad_user" };

  const plan = await db.membershipPlan.findUnique({
    where: { id: input.planId },
    select: { id: true },
  });
  if (!plan) return { ok: false, code: "bad_plan" };

  const existing = await db.subscription.findFirst({
    where: {
      userId: input.userId,
      status: "active",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  });
  if (existing) return { ok: false, code: "already_active" };

  await db.subscription.create({
    data: {
      userId: input.userId,
      planId: input.planId,
      status: "active",
      source: "manual",
      expiresAt:
        input.days === null ? null : new Date(Date.now() + input.days * 86_400_000),
    },
  });
  return { ok: true };
}

/** Revoke — guarded updateMany; revoking a cancelled row reports false. */
export async function revokeMembership(id: string): Promise<boolean> {
  const res = await db.subscription.updateMany({
    where: { id, status: { not: "cancelled" } },
    data: { status: "cancelled" },
  });
  return res.count > 0;
}

export type ExtendResult = { ok: true } | { ok: false; code: "not_extendable" };

/**
 * Extend by N days — only non-cancelled, non-lifetime rows. base = the
 * later of current expiry and now: extending an expired row re-activates
 * it from today; extending an active row stacks forward.
 */
export async function extendMembership(id: string, days: number): Promise<ExtendResult> {
  const row = await db.subscription.findUnique({
    where: { id },
    select: { status: true, expiresAt: true },
  });
  if (!row || row.status === "cancelled" || row.expiresAt === null) {
    return { ok: false, code: "not_extendable" };
  }
  const base = row.expiresAt.getTime() > Date.now() ? row.expiresAt : new Date();
  const res = await db.subscription.updateMany({
    where: { id, status: { not: "cancelled" } },
    data: {
      status: "active",
      expiresAt: new Date(base.getTime() + days * 86_400_000),
    },
  });
  return res.count > 0 ? { ok: true } : { ok: false, code: "not_extendable" };
}
