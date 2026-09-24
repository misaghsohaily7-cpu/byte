/**
 * autosave-ticker.ts — the 15s autosave scheduler, extracted (Rail F1b) so
 * the interval's STABILITY contract is unit-testable with fake timers.
 *
 * Why it exists: the effective save function rebinds on every keystroke
 * (its payload builders depend on live state). If the interval effect
 * named those functions directly, React would tear down and re-create the
 * interval on every keystroke and continuous typing would defer saves
 * indefinitely. The ticker bakes the interval ONCE and reads the
 * dirty/saving guards through `shouldRun` at fire time — exactly what the
 * editor's ref pattern (saveNowRef / autosaveGuardRef) provides.
 */
export type AutosaveTickerDeps = {
  /** perform one autosave pass (fire-and-forget) */
  tick: () => void;
  /** live guard state read at every tick, not at registration time */
  shouldRun: () => { dirty: boolean; saving: boolean };
  intervalMs: number;
};

/**
 * Start the autosave interval. Returns the cleanup fn. The interval is
 * created exactly once per call — re-renders cannot reset its cadence.
 */
export function startAutosaveTicker(deps: AutosaveTickerDeps): () => void {
  const iv = setInterval(() => {
    const { dirty, saving } = deps.shouldRun();
    if (dirty && !saving) deps.tick();
  }, deps.intervalMs);
  return () => clearInterval(iv);
}
