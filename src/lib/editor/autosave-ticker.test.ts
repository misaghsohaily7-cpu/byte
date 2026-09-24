/**
 * autosave-ticker.test.ts — Rail F1b: pins the AUTOSAVE-STABILITY contract.
 *
 * The bug this protects against: the interval effect used to name saveNow
 * directly, whose payload builders rebind on every keystroke — React tore
 * down and re-created the interval constantly, so continuous typing could
 * defer saves indefinitely. The ticker bakes the interval ONCE and reads
 * the guards at fire time; these fake-timer cases pin the cadence across
 * guard-state changes (dirty / saving) — the exact lifecycle a typing
 * editor produces.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startAutosaveTicker } from "./autosave-ticker";

const IV = 15_000;

let ticks: number;
let guard: { dirty: boolean; saving: boolean };
let tickImpl: () => void;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  ticks = 0;
  guard = { dirty: false, saving: false };
  tickImpl = () => {
    ticks += 1;
  };
  stop = startAutosaveTicker({
    tick: () => tickImpl(),
    shouldRun: () => ({ dirty: guard.dirty, saving: guard.saving }),
    intervalMs: IV,
  });
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("Rail F1b — autosave ticker stability", () => {
  it("fires on schedule while dirty and not saving", () => {
    guard.dirty = true;
    vi.advanceTimersByTime(IV * 3);
    expect(ticks).toBe(3);
  });

  it("keeps the SAME interval cadence while guard state flips mid-session", () => {
    // the pre-fix bug skipped whole windows when typing → saving → typing;
    // the baked interval must not lose or double a window
    guard.dirty = true;
    vi.advanceTimersByTime(IV);
    expect(ticks).toBe(1);

    guard.saving = true;
    vi.advanceTimersByTime(IV * 2);
    expect(ticks).toBe(1); // skipped while saving, never backfilled in a burst

    guard.saving = false;
    vi.advanceTimersByTime(IV);
    expect(ticks).toBe(2);
  });

  it("never ticks while clean (nothing to save)", () => {
    vi.advanceTimersByTime(IV * 4);
    expect(ticks).toBe(0);

    guard.dirty = true;
    vi.advanceTimersByTime(IV);
    expect(ticks).toBe(1);
  });

  it("cleanup stops the interval (unmount semantics)", () => {
    guard.dirty = true;
    stop();
    vi.advanceTimersByTime(IV * 2);
    expect(ticks).toBe(0);
  });

  it("a keystroke rebind of the tick closure never resets the cadence", () => {
    // the pre-fix failure shape: saveNow's identity changed every keystroke.
    // Here the tick closure is REPLACED between windows (like a fresh
    // buildAutosavePayload each re-render) — the interval must keep its
    // established beat and never skip or collapse windows.
    guard.dirty = true;
    vi.advanceTimersByTime(IV);
    expect(ticks).toBe(1);

    const rebound: string[] = [];
    tickImpl = () => {
      rebound.push("rebinder"); // simulate a new saveNow identity
    };
    vi.advanceTimersByTime(IV);
    expect(rebound).toHaveLength(1);
    expect(ticks).toBe(1); // the old closure is gone, NOT still firing in step
  });
});
