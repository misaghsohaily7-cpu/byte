import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { setting: { findUnique: vi.fn() }, membershipAuditEvent: { findMany: vi.fn() } } }));
vi.mock("@/lib/tools/calculator-registry", () => ({ CALCULATORS: [], getCalculatorCategoryKey: vi.fn() }));

import { canUseClubFeature, createClubEntitlementSnapshot, createInitialClubPolicy } from "./club-policy";

const feature = (minAccessLevel: "public" | "club" | "pro", status: "active" | "soon" | "disabled" = "active") => ({
  minAccessLevel,
  status,
  showInHub: true,
  showOnRecipe: false,
  usageEnabled: status === "active",
  lockMessageFa: "",
  lockMessageEn: "",
  ctaFa: "",
  ctaEn: "",
});

describe("BYTE Club entitlement policies", () => {
  it("preserves a purchased feature after its minimum tier is raised", () => {
    const snapshot = { schemaVersion: 1, policyRevision: 4, accessLevel: "club", tools: [], features: ["saved-formulas"] };
    expect(canUseClubFeature(feature("pro"), "club", snapshot, { type: "feature", key: "saved-formulas" })).toBe(true);
  });

  it("does not use snapshots to bypass emergency disables or invalid tiers", () => {
    const snapshot = { schemaVersion: 1, policyRevision: 4, accessLevel: "club", tools: ["ice-water"], features: [] };
    expect(canUseClubFeature(feature("pro", "disabled"), "club", snapshot, { type: "tool", key: "ice-water" })).toBe(false);
    expect(canUseClubFeature(feature("pro"), "guest", snapshot, { type: "tool", key: "ice-water" })).toBe(false);
    expect(canUseClubFeature(feature("pro"), "club", { ...snapshot, accessLevel: "unknown" }, { type: "tool", key: "ice-water" })).toBe(false);
  });

  it("lets current access receive newly added benefits without editing old snapshots", () => {
    const snapshot = { schemaVersion: 1, policyRevision: 1, accessLevel: "club", tools: [], features: [] };
    expect(canUseClubFeature(feature("club"), "club", snapshot, { type: "feature", key: "new-lab-feature" })).toBe(true);
  });

  it("creates checkout snapshots only from active, enabled entitlements at the purchased tier", () => {
    const policy = createInitialClubPolicy();
    policy.features["saved-formulas"] = feature("public");
    policy.features["scenario-comparison"] = feature("pro");
    policy.features["shopping-list"] = feature("club", "soon");
    const snapshot = createClubEntitlementSnapshot(policy, "club");
    expect(snapshot.features).toContain("saved-formulas");
    expect(snapshot.features).not.toContain("scenario-comparison");
    expect(snapshot.features).not.toContain("shopping-list");
  });
});
