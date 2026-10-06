/**
 * cook.test.ts (CM1) — the PURE Cook Mode core: mode-aware scaler, concurrent
 * timers, tap-zone/keyboard intent, wake-lock capability.
 */
import { describe, expect, it } from "vitest";

import { formatAmount, formatPieces, hasFormula, scaleIngredients, type CookFormula } from "./scaler";
import { createTimer, formatClock, isComplete, reduceTimers, startedTimers } from "./cook-timer";
import { stepKeyIntent, tapZoneIntent } from "./tap-zone";
import { acquireWakeLock, releaseWakeLock, wakeLockSupported } from "./wake-lock";

describe("CM1 — scaler (mode-aware, vertical-agnostic)", () => {
  it("1. standard: 4→2 servings halves every amount", () => {
    const f: CookFormula = {
      measureMode: "standard",
      servings: 4,
      targetPieces: 1,
      targetWeightPerPieceG: 0,
      rows: [
        { ingredient: "a", amount: 500, unit: "g" },
        { ingredient: "b", amount: 250, unit: "ml" },
      ],
    };
    const half = scaleIngredients(f, { servings: 2 });
    expect(half.map((r) => r.scaled)).toEqual([250, 125]);
    expect(half[0].displayUnit).toBe("g");
    const same = scaleIngredients(f, { servings: 4 });
    expect(same.map((r) => r.scaled)).toEqual([500, 250]);
  });

  it("2. bakers: pieces 2→4 doubles flour (existing bakers math)", () => {
    const f: CookFormula = {
      measureMode: "bakers",
      targetPieces: 2,
      targetWeightPerPieceG: 500,
      rows: [
        { ingredient: "flour", amount: 100, isFlour: true },
        { ingredient: "water", amount: 65, isWater: true },
      ],
    };
    const at2 = scaleIngredients(f, { pieces: 2, weightPerPieceG: 500 });
    const at4 = scaleIngredients(f, { pieces: 4, weightPerPieceG: 500 });
    expect(at4[0].scaled).toBeCloseTo(at2[0].scaled * 2, 5);
    expect(at2[0].displayUnit).toBe("g");
    // flour = 1000 * 100/165 at 2 pieces
    expect(at2[0].scaled).toBeCloseTo((1000 * 100) / 165, 1);
  });

  it("3. ratio: cups 1→3 triples amounts", () => {
    const f: CookFormula = {
      measureMode: "ratio",
      targetPieces: 1,
      targetWeightPerPieceG: 100,
      rows: [{ ingredient: "coffee", amount: 1, unit: "part" }],
    };
    const one = scaleIngredients(f, { cups: 1 });
    const three = scaleIngredients(f, { cups: 3 });
    expect(three[0].scaled).toBeCloseTo(one[0].scaled * 3, 5);
    expect(one[0].scaled).toBe(100);
  });

  it("4. no formula rows → scaler hidden (no rows)", () => {
    const f: CookFormula = { measureMode: "standard", targetPieces: 1, targetWeightPerPieceG: 0, rows: [] };
    expect(hasFormula(f)).toBe(false);
    expect(scaleIngredients(f, { servings: 2 })).toEqual([]);
  });

  it("format helpers: 1-decimal grams + friendly piece fractions", () => {
    expect(formatAmount(250)).toBe("250");
    expect(formatAmount(333.25)).toBe("333.3");
    expect(formatPieces(0.5)).toBe("½");
    expect(formatPieces(1.5)).toBe("1½");
    expect(formatPieces(2)).toBe("2");
  });
});

describe("CM1 — cook-timer (concurrent)", () => {
  it("5. formatClock: mm:ss / h:mm:ss + complete flag at 0", () => {
    expect(formatClock(90)).toBe("1:30");
    expect(formatClock(3661)).toBe("1:01:01");
    expect(formatClock(59)).toBe("0:59");
    expect(isComplete(createTimer("t", "x", 0))).toBe(true);
    expect(isComplete(createTimer("t", "x", 10))).toBe(false);
  });

  it("6. two concurrent timers run independently", () => {
    let list = [createTimer("a", "dough", 10), createTimer("b", "sauce", 5)];
    list = reduceTimers(list, { type: "start", id: "a" });
    list = reduceTimers(list, { type: "start", id: "b" });
    list = reduceTimers(list, { type: "tick", id: "a", by: 3 });
    expect(list.find((t) => t.id === "a")?.remaining).toBe(7);
    expect(list.find((t) => t.id === "b")?.remaining).toBe(5); // untouched
    expect(startedTimers(list)).toHaveLength(2);
    // pause a; b keeps its running flag
    list = reduceTimers(list, { type: "pause", id: "a" });
    expect(list.find((t) => t.id === "a")?.running).toBe(false);
    expect(list.find((t) => t.id === "b")?.running).toBe(true);
  });

  it("a timer auto-stops and reads complete at 0", () => {
    let list = [createTimer("a", "x", 2)];
    list = reduceTimers(list, { type: "start", id: "a" });
    list = reduceTimers(list, { type: "tick", id: "a", by: 5 });
    expect(list[0].remaining).toBe(0);
    expect(list[0].running).toBe(false);
    expect(isComplete(list[0])).toBe(true);
  });

  it("reset restores duration; remove drops the row", () => {
    let list = [createTimer("a", "x", 10)];
    list = reduceTimers(list, { type: "tick", id: "a", by: 4 });
    list = reduceTimers(list, { type: "reset", id: "a" });
    expect(list[0].remaining).toBe(10);
    expect(reduceTimers(list, { type: "remove", id: "a" })).toEqual([]);
  });
});

describe("CM1 — tap-zone + keyboard intent (RTL)", () => {
  it("7. left half = next, right half = prev; timer taps are handled elsewhere", () => {
    expect(tapZoneIntent(10, 100)).toBe("next");
    expect(tapZoneIntent(90, 100)).toBe("prev");
    expect(tapZoneIntent(50, 100)).toBe("prev"); // exact midpoint → right/prev
  });

  it("keyboard mirrors tap zones; Escape exits", () => {
    expect(stepKeyIntent("ArrowLeft")).toBe("next");
    expect(stepKeyIntent("ArrowRight")).toBe("prev");
    expect(stepKeyIntent("Escape")).toBe("exit");
    expect(stepKeyIntent("Enter")).toBeNull();
  });
});

describe("CM1 — wake-lock capability", () => {
  it("8. unsupported navigator → absent, no throw", async () => {
    expect(wakeLockSupported(undefined)).toBe(false);
    expect(wakeLockSupported({})).toBe(false);
    expect(await acquireWakeLock(undefined)).toBeNull();
    await expect(releaseWakeLock(null)).resolves.toBeUndefined();
  });

  it("supported → acquires; a throwing request resolves null", async () => {
    const sentinel = { release: async () => {} };
    expect(wakeLockSupported({ wakeLock: { request: async () => sentinel } })).toBe(true);
    expect(await acquireWakeLock({ wakeLock: { request: async () => sentinel } })).toBe(sentinel);
    expect(
      await acquireWakeLock({
        wakeLock: {
          request: async () => {
            throw new Error("denied");
          },
        },
      }),
    ).toBeNull();
  });
});
