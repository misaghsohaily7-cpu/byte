import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  ingredient: {
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  formulaItem: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

const dbMock = vi.hoisted(() => ({
  $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
}));

const revalidateContentMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: revalidateContentMock }));

import { mergeIngredients } from "./taxonomy";

describe("mergeIngredients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects merging an ingredient into itself", async () => {
    const res = await mergeIngredients("flour", "flour");
    expect(res).toEqual({ ok: false, reason: "same_ingredient" });
    expect(dbMock.$transaction).not.toHaveBeenCalled();
    expect(revalidateContentMock).not.toHaveBeenCalled();
  });

  it("returns not_found when either ingredient is missing", async () => {
    tx.ingredient.findUnique.mockResolvedValueOnce({ id: "jw-flour", verticals: [] }).mockResolvedValueOnce(null);

    const res = await mergeIngredients("jw-flour", "bread-flour");
    expect(res).toEqual({ ok: false, reason: "not_found" });
    expect(tx.ingredient.delete).not.toHaveBeenCalled();
    expect(revalidateContentMock).not.toHaveBeenCalled();
  });

  it("moves unique items, sums same-unit items, skips unit conflicts, unions verticals, and deletes source", async () => {
    tx.ingredient.findUnique
      .mockResolvedValueOnce({ id: "jw-flour", verticals: [{ id: "bakery" }, { id: "pastry" }] })
      .mockResolvedValueOnce({ id: "bread-flour", verticals: [{ id: "bakery" }] });

    tx.formulaItem.findMany.mockResolvedValueOnce([
      { id: "fi-move", variationId: "v1", bakersPct: 100, unit: "g" },
      { id: "fi-sum", variationId: "v2", bakersPct: 12.345, unit: "g" },
      { id: "fi-conflict", variationId: "v3", bakersPct: 1, unit: "cup" },
    ]);

    tx.formulaItem.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "fi-target-v2", bakersPct: 50.111, unit: "g" })
      .mockResolvedValueOnce({ id: "fi-target-v3", bakersPct: 200, unit: "g" });

    const res = await mergeIngredients("jw-flour", "bread-flour");

    expect(res).toEqual({
      ok: true,
      movedItems: 1,
      mergedItems: 1,
      skippedUnitConflicts: 1,
    });

    expect(tx.formulaItem.update).toHaveBeenCalledWith({
      where: { id: "fi-move" },
      data: { ingredientId: "bread-flour" },
    });
    expect(tx.formulaItem.update).toHaveBeenCalledWith({
      where: { id: "fi-target-v2" },
      data: { bakersPct: 62.456 },
    });
    expect(tx.formulaItem.delete).toHaveBeenCalledWith({ where: { id: "fi-sum" } });
    expect(tx.formulaItem.delete).toHaveBeenCalledWith({ where: { id: "fi-conflict" } });

    expect(tx.ingredient.update).toHaveBeenCalledWith({
      where: { id: "bread-flour" },
      data: { verticals: { connect: [{ id: "pastry" }] } },
    });
    expect(tx.ingredient.delete).toHaveBeenCalledWith({ where: { id: "jw-flour" } });
    expect(revalidateContentMock).toHaveBeenCalledTimes(1);
  });
});
