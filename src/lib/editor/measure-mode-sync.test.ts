/**
 * measure-mode-sync.test.ts — Rail F2: pins the vertical-switch measure
 * mode rule (silently follow vs confirm), the load-bearing detail behind
 * the AlertDialog that replaced window.confirm.
 */
import { describe, expect, it } from "vitest";

import { modeSwitchApply, syncMeasureModes } from "./measure-mode-sync";

const v = (measureMode: string, rowCount = 0) => ({
  formula: Array.from({ length: rowCount }, () => ({})),
  measureMode,
});

describe("Rail F2 — vertical switch → measure mode sync", () => {
  it("all variations empty or already in the default → SILENT follow", () => {
    const d = syncMeasureModes([v("bakers"), v("bakers", 3)], "bakers");
    expect(d).toEqual({ kind: "silent", varied: true });
  });

  it("a rows-bearing variation in another mode needs CONFIRM (with the count)", () => {
    const d = syncMeasureModes([v("bakers"), v("ratio", 7)], "bakers");
    expect(d).toEqual({ kind: "confirm", filled: 1, def: "bakers" });
  });

  it("empty-state recipe family → silent with nothing varied", () => {
    expect(syncMeasureModes([], "bakers")).toEqual({ kind: "silent", varied: false });
  });

  it("counts every deviating rows-bearing variation", () => {
    const d = syncMeasureModes(
      [v("ratio", 2), v("standard", 1), v("bakers"), v("bakers", 5)],
      "bakers",
    );
    expect(d).toEqual({ kind: "confirm", filled: 2, def: "bakers" });
  });

  it("modeSwitchApply touches ONLY rows-bearing deviations (rows preserved elsewhere)", () => {
    expect(modeSwitchApply(v("ratio", 4), "bakers")).toBe(true);
    expect(modeSwitchApply(v("bakers", 4), "bakers")).toBe(false);
    expect(modeSwitchApply(v("ratio", 0), "bakers")).toBe(false);
  });
});
