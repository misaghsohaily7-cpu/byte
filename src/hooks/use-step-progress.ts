"use client";

/**
 * Per-variation checklists — METHOD steps and INGREDIENTS are stored in
 * separate localStorage namespaces, so each list keeps its own progress.
 *
 * Same lint-clean useSyncExternalStore pattern as language/favorites:
 * module-level cache + per-key listener sets, no setState in effects.
 */

import { useCallback, useSyncExternalStore } from "react";

const STEP_PREFIX = "byte:steps:";
const INGREDIENT_PREFIX = "byte:ingredients:";
const EMPTY: boolean[] = [];

/** key -> state array (stable reference between writes) */
const cache = new Map<string, boolean[]>();
/** key -> listener sets */
const listeners = new Map<string, Set<() => void>>();

function readKey(storageKey: string): boolean[] {
  const cached = cache.get(storageKey);
  if (cached) return cached;
  let value: boolean[] = EMPTY;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((p) => typeof p === "boolean")) {
        value = parsed;
      }
    }
  } catch {
    /* private mode / corrupted entry — start clean */
  }
  cache.set(storageKey, value);
  return value;
}

function writeKey(storageKey: string, value: boolean[]) {
  cache.set(storageKey, value);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    /* storage unavailable — state still lives for this session */
  }
  listeners.get(storageKey)?.forEach((listener) => listener());
}

function subscribeKey(storageKey: string, onChange: () => void): () => void {
  let set = listeners.get(storageKey);
  if (!set) {
    set = new Set();
    listeners.set(storageKey, set);
  }
  set.add(onChange);
  return () => set!.delete(onChange);
}

function useChecklistProgress(storageKey: string, total: number) {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeKey(storageKey, onChange),
    [storageKey],
  );
  const getSnapshot = useCallback(() => readKey(storageKey), [storageKey]);

  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => EMPTY, // SSR/hydration-safe
  );

  const toggle = useCallback(
    (index: number) => {
      const current = readKey(storageKey);
      const next = current.slice();
      while (next.length < total) next.push(false);
      next[index] = !next[index];
      writeKey(storageKey, next);
    },
    [storageKey, total],
  );

  const set = useCallback(
    (index: number, checked: boolean) => {
      if (!Number.isInteger(index) || index < 0 || index >= total) return;
      const current = readKey(storageKey);
      const next = current.slice(0, total);
      while (next.length < total) next.push(false);
      if (next[index] === checked) return;
      next[index] = checked;
      writeKey(storageKey, next);
    },
    [storageKey, total],
  );

  const setAll = useCallback(
    (checked: boolean) => {
      if (total <= 0) return;
      const current = readKey(storageKey);
      if (current.length === total && current.every((value) => value === checked)) return;
      writeKey(storageKey, Array.from({ length: total }, () => checked));
    },
    [storageKey, total],
  );

  const reset = useCallback(() => writeKey(storageKey, []), [storageKey]);

  const done = state.slice(0, total).reduce<number>((n, ticked) => n + (ticked ? 1 : 0), 0);

  return { state, toggle, set, setAll, reset, done, total };
}

export function useStepProgress(key: string, total: number) {
  return useChecklistProgress(STEP_PREFIX + key, total);
}

/** Ingredient ticks are kept apart from method steps and survive reloads. */
export function useIngredientProgress(key: string, total: number) {
  return useChecklistProgress(INGREDIENT_PREFIX + key, total);
}
