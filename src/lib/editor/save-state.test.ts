/**
 * save-state.test.ts — Rail E6: the save-lifecycle machine. Pins every
 * transition the UI depends on: edit/clean, saving, transient saved,
 * persistent error, concurrent-save blocking, and mid-save edits.
 */
import { describe, expect, it } from "vitest";

import {
  INITIAL_SAVE_STATE,
  canStartSave,
  formatClock,
  saveReducer,
  type SaveState,
} from "./save-state";

const run = (events: Parameters<typeof saveReducer>[1][]): SaveState =>
  events.reduce((s, e) => saveReducer(s, e), INITIAL_SAVE_STATE);

describe("Rail E6 — saveReducer", () => {
  it("1. idle → dirty on edit", () => {
    expect(run([{ type: "EDIT" }]).status).toBe("dirty");
  });

  it("2. dirty → saving on save trigger", () => {
    expect(run([{ type: "EDIT" }, { type: "SAVE_START" }]).status).toBe("saving");
  });

  it("3. saving → saved on success and records lastSavedAt", () => {
    const s = run([{ type: "EDIT" }, { type: "SAVE_START" }, { type: "SAVE_OK", at: 12345 }]);
    expect(s.status).toBe("saved");
    expect(s.lastSavedAt).toBe(12345);
    expect(s.error).toBeNull();
  });

  it("4. saved → idle after the expiry tick (no new edits)", () => {
    const s = run([
      { type: "EDIT" },
      { type: "SAVE_START" },
      { type: "SAVE_OK", at: 1 },
      { type: "SAVED_EXPIRE" },
    ]);
    expect(s.status).toBe("idle");
    expect(s.lastSavedAt).toBe(1); // timestamp survives for "All saved · HH:MM"
  });

  it("5. saving → error on failure, capturing the message", () => {
    const s = run([{ type: "EDIT" }, { type: "SAVE_START" }, { type: "SAVE_FAIL", error: "http-500" }]);
    expect(s.status).toBe("error");
    expect(s.error).toBe("http-500");
  });

  it("6. concurrent saves are blocked (SAVE_START during saving is a no-op)", () => {
    const mid = run([{ type: "EDIT" }, { type: "SAVE_START" }]);
    expect(canStartSave(mid)).toBe(false);
    expect(saveReducer(mid, { type: "SAVE_START" })).toBe(mid); // same identity
  });

  it("7. edits during a save take priority — SAVE_OK returns to dirty, not saved", () => {
    const s = run([
      { type: "EDIT" },
      { type: "SAVE_START" },
      { type: "EDIT" }, // newer edit lands mid-flight
      { type: "SAVE_OK", at: 9 },
    ]);
    expect(s.status).toBe("dirty");
    expect(s.lastSavedAt).toBe(9); // the save still landed
    expect(s.dirtyDuringSave).toBe(false);
  });

  it("8. undo back to the committed snapshot (CLEAN) re-marks idle", () => {
    const s = run([{ type: "EDIT" }, { type: "CLEAN" }]);
    expect(s.status).toBe("idle");
  });

  it("error persists until the next EDIT (never silently cleared)", () => {
    const err = run([{ type: "EDIT" }, { type: "SAVE_START" }, { type: "SAVE_FAIL", error: "boom" }]);
    expect(saveReducer(err, { type: "SAVED_EXPIRE" })).toBe(err);
    expect(saveReducer(err, { type: "EDIT" }).status).toBe("dirty");
  });
});

describe("Rail E6 — formatClock", () => {
  it("renders a locale-stable 24h HH:MM", () => {
    expect(formatClock(new Date(2026, 0, 1, 9, 5).getTime())).toBe("09:05");
    expect(formatClock(new Date(2026, 0, 1, 14, 3).getTime())).toBe("14:03");
  });
});
