"use client";

/**
 * Per-variation cooking progress — which METHOD steps the cook has ticked.
 * Persisted in localStorage under `byte:steps:<recipeSlug>/<variationSlug>`
 * so progress survives reloads (and clears only when the user resets it).
 *
 * Same lint-clean useSyncExternalStore pattern as language/favorites:
 * module-level cache + per-key listener sets, no setState in effects.
 */

import { useCallback, useSyncExternalStore } from "react";

const PREFIX = "byte:steps:";
const EMPTY: boolean[] = [];

/** key -> state array (stable reference between writes) */
const cache = new Map<string, boolean[]>();
/** key -> listener sets */
const listeners = new Map<string, Set<() => void>>();

function readKey(key: string): boolean[] {
  const cached = cache.get(key);
  if (cached) return cached;
  let value: boolean[] = EMPTY;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((p) => typeof p === "boolean")) {
        value = parsed;
      }
    }
  } catch {
    /* private mode / corrupted entry — start clean */
  }
  cache.set(key, value);
  return value;
}

function writeKey(key: string, value: boolean[]) {
  cache.set(key, value);
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable — state still lives for this session */
  }
  listeners.get(key)?.forEach((listener) => listener());
}

function subscribeKey(key: string, onChange: () => void): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(onChange);
  return () => set!.delete(onChange);
}

export function useStepProgress(key: string, total: number) {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeKey(key, onChange),
    [key],
  );
  const getSnapshot = useCallback(() => readKey(key), [key]);

  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => EMPTY, // SSR/hydration-safe
  );

  const toggle = useCallback(
    (index: number) => {
      const current = readKey(key);
      const next = current.slice();
      while (next.length < total) next.push(false);
      next[index] = !next[index];
      writeKey(key, next);
    },
    [key, total],
  );

  const reset = useCallback(() => writeKey(key, []), [key]);

  const done = state.reduce<number>((n, ticked) => n + (ticked ? 1 : 0), 0);

  return { state, toggle, reset, done, total };
}
