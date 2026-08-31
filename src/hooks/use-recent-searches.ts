"use client";

/**
 * Recent search terms — localStorage-backed ("byte:search:recent"),
 * max 5 entries, deduped, newest first. Same lint-clean external-store
 * pattern as language/favorites/step-progress.
 */

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "byte:search:recent";
const MAX = 5;
const EMPTY: string[] = [];

const listeners = new Set<() => void>();
let cached: string[] | null = null;

function read(): string[] {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cached = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    cached = [];
  }
  return cached;
}

function write(next: string[]) {
  cached = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* private mode — in-memory only */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getServerSnapshot = () => EMPTY;

export function useRecentSearches() {
  const recent = useSyncExternalStore(subscribe, read, getServerSnapshot);

  const remember = useCallback((term: string) => {
    const q = term.trim();
    if (!q) return;
    const normalized = q.slice(0, 60);
    const current = read();
    const next = [normalized, ...current.filter((t) => t !== normalized)].slice(0, MAX);
    write(next);
  }, []);

  const remove = useCallback((term: string) => {
    write(read().filter((t) => t !== term));
  }, []);

  const clear = useCallback(() => write([]), []);

  return { recent, remember, remove, clear };
}
