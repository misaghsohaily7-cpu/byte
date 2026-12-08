import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findManyPlans: vi.fn(),
  findFirstPlan: vi.fn(),
  countArticles: vi.fn(),
  findSetting: vi.fn(),
  canAcceptPayments: vi.fn(),
  isGatingEnabled: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    membershipPlan: {
      findMany: h.findManyPlans,
      findFirst: h.findFirstPlan,
    },
    article: { count: h.countArticles },
    setting: { findUnique: h.findSetting },
  },
}));
vi.mock("@/lib/payments", () => ({
  canAcceptPayments: h.canAcceptPayments,
}));
vi.mock("@/lib/settings", () => ({
  isGatingEnabled: h.isGatingEnabled,
}));

import { createInitialClubPolicy, type ClubPolicy } from "@/lib/club-policy";
import {
  evaluateClubLaunchReadiness,
  getSellablePlan,
  listActivePlans,
} from "./members";

function makeClubPlanRow(overrides: Partial<{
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
}> = {}) {
  return {
    id: "plan-club-monthly",
    slug: "club-monthly",
    nameFa: "آزمایشگاه بایت · ۳۰ روزه",
    nameEn: "BYTE LAB · 30 days",
    descriptionFa: "دسترسی به ابزارهای آزمایشگاه",
    descriptionEn: "Access to LAB tools",
    badgeFa: null,
    badgeEn: null,
    sortOrder: 0,
    priceAmount: 149000,
    currency: "IRT",
    interval: "monthly",
    accessLevel: "club",
    isActive: true,
    featuresFa: ["ابزارهای محاسباتی"],
    featuresEn: ["Lab calculators"],
    ...overrides,
  };
}

function makeReadyPolicy(): ClubPolicy {
  const policy = createInitialClubPolicy();
  policy.salesOpen = true;
  return policy;
}

describe("BYTE CLUB readiness and plan catalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.countArticles.mockResolvedValue(0);
    h.findSetting.mockResolvedValue(null);
    h.canAcceptPayments.mockReturnValue(true);
    h.isGatingEnabled.mockResolvedValue(true);
  });

  it("evaluates clubReady and proReady from gating and active tool policy", () => {
    const policy = makeReadyPolicy();

    const gatedOff = evaluateClubLaunchReadiness({
      policy,
      gatingEnabled: false,
      clubDossiers: 0,
      proDossiers: 0,
      freeSamples: 0,
    });
    expect(gatedOff.clubReady).toBe(false);
    expect(gatedOff.proReady).toBe(false);
    expect(gatedOff.clubToolsReady).toBe(true);
    expect(gatedOff.proToolsReady).toBe(true);

    const gatedOn = evaluateClubLaunchReadiness({
      policy,
      gatingEnabled: true,
      clubDossiers: 0,
      proDossiers: 0,
      freeSamples: 0,
    });
    expect(gatedOn.clubReady).toBe(true);
    expect(gatedOn.proReady).toBe(true);
    expect(gatedOn.proFeaturesReady).toBe(false);

    const brokenLabPolicy = makeReadyPolicy();
    brokenLabPolicy.tools["dough-temperature"] = {
      ...brokenLabPolicy.tools["dough-temperature"],
      status: "disabled",
    };
    const labIncomplete = evaluateClubLaunchReadiness({
      policy: brokenLabPolicy,
      gatingEnabled: true,
      clubDossiers: 6,
      proDossiers: 2,
      freeSamples: 2,
    });
    expect(labIncomplete.clubToolsReady).toBe(false);
    expect(labIncomplete.clubReady).toBe(false);
  });

  it("excludes test-* plans and enables purchase when policy, gating, and gateway are ready", async () => {
    const policy = makeReadyPolicy();
    h.findSetting.mockResolvedValue({ value: JSON.stringify(policy) });
    h.findManyPlans.mockResolvedValue([makeClubPlanRow()]);

    const plans = await listActivePlans();

    expect(h.findManyPlans).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          slug: { not: { startsWith: "test-" } },
        }),
      }),
    );
    expect(plans).toHaveLength(1);
    expect(plans[0].canPurchase).toBe(true);
    expect(plans[0].saleBlockReason).toBeNull();
  });

  it("reports sales_closed_by_admin when salesOpen is false", async () => {
    const policy = createInitialClubPolicy();
    policy.salesOpen = false;
    h.findSetting.mockResolvedValue({ value: JSON.stringify(policy) });
    h.findManyPlans.mockResolvedValue([makeClubPlanRow()]);

    const plans = await listActivePlans();

    expect(plans[0].canPurchase).toBe(false);
    expect(plans[0].saleBlockReason).toBe("sales_closed_by_admin");
  });

  it("enforces test-* exclusion and readiness gates in getSellablePlan", async () => {
    const policy = makeReadyPolicy();
    h.findSetting.mockResolvedValue({ value: JSON.stringify(policy) });
    h.findFirstPlan.mockResolvedValue(makeClubPlanRow());

    const sellable = await getSellablePlan("plan-club-monthly");
    expect(h.findFirstPlan).toHaveBeenCalledWith({
      where: {
        id: "plan-club-monthly",
        isActive: true,
        slug: { not: { startsWith: "test-" } },
      },
    });
    expect(sellable).not.toBeNull();
    expect(sellable?.entitlementSnapshot.accessLevel).toBe("club");

    h.isGatingEnabled.mockResolvedValue(false);
    expect(await getSellablePlan("plan-club-monthly")).toBeNull();

    h.isGatingEnabled.mockResolvedValue(true);
    policy.salesOpen = false;
    h.findSetting.mockResolvedValue({ value: JSON.stringify(policy) });
    expect(await getSellablePlan("plan-club-monthly")).toBeNull();
  });
});
