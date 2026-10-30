import { describe, expect, it } from "vitest";
import { applyCartIntent, cartDeltaAfterMerge, cartMergeReconciliation, mergeCartItems, normalizeCartItems } from "./cart-sync";

describe("cart synchronization rules", () => {
  it("normalizes duplicate/invalid slugs and clamps quantities", () => {
    expect(normalizeCartItems([
      { slug: " scale ", qty: 2 }, { slug: "scale", qty: 4 }, { slug: "", qty: 1 }, { slug: "filter", qty: 200 },
    ])).toEqual([{ slug: "scale", qty: 6 }, { slug: "filter", qty: 99 }]);
  });

  it("preserves validated price snapshots without inventing one for legacy cart rows", () => {
    expect(normalizeCartItems([
      { slug: "scale", qty: 1, unitPriceToman: "450000" },
      { slug: "kettle", qty: 2, unitPriceToman: "not-a-price" },
      { slug: "legacy", qty: 1 },
    ])).toEqual([
      { slug: "scale", qty: 1, unitPriceToman: "450000" },
      { slug: "kettle", qty: 2 },
      { slug: "legacy", qty: 1 },
    ]);
  });

  it("merges guest and account quantities by sum, capped at 99, without duplicate lines", () => {
    expect(mergeCartItems(
      [{ slug: "scale", qty: 3 }, { slug: "kettle", qty: 99 }],
      [{ slug: "scale", qty: 2 }, { slug: "filter", qty: 1 }],
    )).toEqual([{ slug: "scale", qty: 5 }, { slug: "kettle", qty: 99 }, { slug: "filter", qty: 1 }]);
  });

  it("keeps the server account price when guest items merge into an existing line", () => {
    expect(mergeCartItems(
      [{ slug: "scale", qty: 2, unitPriceToman: "450000" }],
      [{ slug: "scale", qty: 1, unitPriceToman: "1" }, { slug: "filter", qty: 1, unitPriceToman: "200000" }],
    )).toEqual([
      { slug: "scale", qty: 3, unitPriceToman: "450000" },
      { slug: "filter", qty: 1, unitPriceToman: "200000" },
    ]);
  });

  it("preserves only guest quantity increases made during a merge", () => {
    expect(cartDeltaAfterMerge(
      [{ slug: "scale", qty: 5 }, { slug: "filter", qty: 2 }, { slug: "kettle", qty: 1 }],
      [{ slug: "scale", qty: 3 }, { slug: "filter", qty: 2 }],
    )).toEqual([{ slug: "scale", qty: 2 }, { slug: "kettle", qty: 1 }]);
  });

  it("applies pending add, set, remove, clear and merge intents deterministically", () => {
    const initial = [{ slug: "scale", qty: 2 }];
    expect(applyCartIntent(initial, { action: "add", requestId: "1", slug: "scale", qty: 3 }))
      .toEqual([{ slug: "scale", qty: 5 }]);
    expect(applyCartIntent(initial, { action: "set", requestId: "2", slug: "scale", qty: 7 }))
      .toEqual([{ slug: "scale", qty: 7 }]);
    expect(applyCartIntent(initial, { action: "remove", requestId: "3", slug: "scale" })).toEqual([]);
    expect(applyCartIntent(initial, { action: "clear", requestId: "4" })).toEqual([]);
    expect(applyCartIntent(initial, { action: "merge", requestId: "5", items: [{ slug: "scale", qty: 4 }, { slug: "filter", qty: 1 }] }))
      .toEqual([{ slug: "scale", qty: 6 }, { slug: "filter", qty: 1 }]);
  });

  it("creates corrections for guest changes made while merge is in flight", () => {
    expect(cartMergeReconciliation(
      [{ slug: "scale", qty: 5 }, { slug: "filter", qty: 2 }],
      [{ slug: "scale", qty: 3 }, { slug: "filter", qty: 2 }],
      [{ slug: "scale", qty: 5 }, { slug: "filter", qty: 1 }, { slug: "kettle", qty: 1 }],
    )).toEqual([
      { action: "add", slug: "scale", qty: 2 },
      { action: "set", slug: "filter", qty: 1 },
      { action: "add", slug: "kettle", qty: 1 },
    ]);
  });
});
