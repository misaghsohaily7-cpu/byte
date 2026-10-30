import { beforeEach, describe, expect, it, vi } from "vitest";

const dbHarness = vi.hoisted(() => ({
  productFindFirst: vi.fn(),
  productFindUnique: vi.fn(),
  productUpdateMany: vi.fn(),
  productDeleteMany: vi.fn(),
  recipeFindFirst: vi.fn(),
  recipeFindUnique: vi.fn(),
  recipeUpdateMany: vi.fn(),
  recipeDeleteMany: vi.fn(),
  verticalFindUnique: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    product: {
      findFirst: dbHarness.productFindFirst,
      findUnique: dbHarness.productFindUnique,
      updateMany: dbHarness.productUpdateMany,
      deleteMany: dbHarness.productDeleteMany,
    },
    recipe: {
      findFirst: dbHarness.recipeFindFirst,
      findUnique: dbHarness.recipeFindUnique,
      updateMany: dbHarness.recipeUpdateMany,
      deleteMany: dbHarness.recipeDeleteMany,
    },
    vertical: { findUnique: dbHarness.verticalFindUnique },
  },
}));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: vi.fn() }));
vi.mock("@/lib/repositories/recipes", () => ({
  slugifyEn: (value: string) => value.toLowerCase().replace(/\s+/g, "-"),
  assertRecipePublishable: vi.fn(),
}));
vi.mock("@/lib/repositories/referrals", () => ({ markReferralSuccess: vi.fn() }));

import {
  deletePartnerProduct,
  deletePartnerRecipe,
  updatePartnerProduct,
  updatePartnerRecipe,
} from "./partners";

describe("partner-owned content writes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbHarness.productFindFirst.mockResolvedValue({ id: "content-1", sku: null });
    dbHarness.productFindUnique.mockResolvedValue(null);
    dbHarness.productUpdateMany.mockResolvedValue({ count: 1 });
    dbHarness.productDeleteMany.mockResolvedValue({ count: 1 });
    dbHarness.recipeFindFirst.mockResolvedValue({ id: "content-1" });
    dbHarness.recipeFindUnique.mockResolvedValue(null);
    dbHarness.recipeUpdateMany.mockResolvedValue({ count: 1 });
    dbHarness.recipeDeleteMany.mockResolvedValue({ count: 1 });
    dbHarness.verticalFindUnique.mockResolvedValue({ id: "cooking" });
  });

  it("does not update another partner's product and scopes the final write atomically", async () => {
    dbHarness.productFindFirst.mockResolvedValueOnce(null);
    await expect(updatePartnerProduct("partner-a", "partner-b-product", { nameFa: "تغییر" }))
      .resolves.toEqual({ ok: false, error: "not_found" });
    expect(dbHarness.productFindFirst).toHaveBeenCalledWith({
      where: { id: "partner-b-product", partnerId: "partner-a" },
      select: { id: true, sku: true },
    });
    expect(dbHarness.productUpdateMany).not.toHaveBeenCalled();

    dbHarness.productFindFirst.mockResolvedValueOnce({ id: "content-1", sku: null });
    dbHarness.productUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(updatePartnerProduct("partner-a", "content-1", { nameFa: "تغییر" }))
      .resolves.toEqual({ ok: false, error: "not_found" });
    expect(dbHarness.productUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "content-1", partnerId: "partner-a" },
    }));
  });

  it("deletes a product only when the same partner still owns it", async () => {
    dbHarness.productDeleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(deletePartnerProduct("partner-a", "partner-b-product")).resolves.toBe(false);
    expect(dbHarness.productDeleteMany).toHaveBeenCalledWith({
      where: { id: "partner-b-product", partnerId: "partner-a" },
    });
  });

  it("does not update another partner's recipe and scopes the final write atomically", async () => {
    dbHarness.recipeFindFirst.mockResolvedValueOnce(null);
    await expect(updatePartnerRecipe("partner-a", "partner-b-recipe", { titleFa: "تغییر" }))
      .resolves.toEqual({ ok: false, error: "not_found" });
    expect(dbHarness.recipeUpdateMany).not.toHaveBeenCalled();

    dbHarness.recipeFindFirst.mockResolvedValueOnce({ id: "content-1" });
    dbHarness.recipeUpdateMany.mockResolvedValueOnce({ count: 0 });
    await expect(updatePartnerRecipe("partner-a", "content-1", { titleFa: "تغییر" }))
      .resolves.toEqual({ ok: false, error: "not_found" });
    expect(dbHarness.recipeUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "content-1", partnerId: "partner-a" },
    }));
  });

  it("deletes a recipe only when the same partner still owns it", async () => {
    dbHarness.recipeDeleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(deletePartnerRecipe("partner-a", "partner-b-recipe")).resolves.toBe(false);
    expect(dbHarness.recipeDeleteMany).toHaveBeenCalledWith({
      where: { id: "partner-b-recipe", partnerId: "partner-a" },
    });
  });
});
