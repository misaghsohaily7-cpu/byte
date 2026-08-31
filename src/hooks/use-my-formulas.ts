"use client";

/**
 * MY_FORMULAS.DAT — formulas the cook saved from DOUGH.CALC.
 * Persisted in localStorage under `byte:my_formulas` (capped at 24,
 * newest first). Same lint-clean useSyncExternalStore pattern as
 * language/favorites/step-progress: module-level cache + listener set.
 *
 * C5-2 (accounts): when the user is signed in, save()/remove() mirror to
 * /api/me/formulas fire-and-forget (server dedupes by key, newest-ts-wins);
 * `migrateFormulasOnce()` runs the one-time sign-in union merge and is
 * called from <AccountSync/> mounted in the app shell. Local state remains
 * the display source so the UI stays instant and works signed-out.
 */

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";

export type CalcMode = "flour" | "total" | "pieces";

export interface SavedFormula {
  /** composite key "recipeSlug/variationSlug" */
  key: string;
  /** Date.now() at save time — also the list key */
  ts: number;
  label_fa: string;
  label_en: string;
  mode: CalcMode;
  /** one baker's % per formula item, same order as formula.items */
  pcts: number[];
  anchor: { flourG?: number; totalG?: number; pieces?: number; pieceG?: number };
}

const KEY = "byte:my_formulas";
const CAP = 24;
const EMPTY: SavedFormula[] = [];

function isSavedFormula(x: unknown): x is SavedFormula {
  if (typeof x !== "object" || x === null) return false;
  const f = x as Record<string, unknown>;
  return (
    typeof f.key === "string" &&
    typeof f.ts === "number" &&
    typeof f.label_fa === "string" &&
    typeof f.label_en === "string" &&
    (f.mode === "flour" || f.mode === "total" || f.mode === "pieces") &&
    Array.isArray(f.pcts) &&
    f.pcts.every((p) => typeof p === "number") &&
    typeof f.anchor === "object" &&
    f.anchor !== null
  );
}

let cache: SavedFormula[] | null = null;
const listeners = new Set<() => void>();

function read(): SavedFormula[] {
  if (cache) return cache;
  let value = EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) value = parsed.filter(isSavedFormula);
    }
  } catch {
    /* private mode / corrupted entry — start clean */
  }
  cache = value;
  return value;
}

function write(next: SavedFormula[]) {
  cache = next.slice(0, CAP);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable — state still lives for this session */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/* ---------------- server mirror helpers (fire-and-forget) ---------------- */

async function apiMerge(formulas: SavedFormula[]): Promise<void> {
  const res = await fetch("/api/me/formulas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "merge", formulas }),
  });
  if (!res.ok) throw new Error(`formulas_sync_${res.status}`);
}

async function apiRemove(key: string): Promise<void> {
  const res = await fetch(`/api/me/formulas?key=${encodeURIComponent(key)}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`formulas_rm_${res.status}`);
}

/**
 * One-time sign-in merge (called from <AccountSync/>): server rows ∪ local
 * entries, newest-ts-wins per key (the server stores one row per key, so
 * local tweaks of the same formula collapse to their newest save), then the
 * merged set is pushed back up so nothing local-only is lost. Throws on
 * network failure so the caller can retry on the next mount.
 */
export async function migrateFormulasOnce(userId: string): Promise<void> {
  void userId; // server scopes by session; the id documents intent
  const res = await fetch("/api/me/formulas");
  if (!res.ok) throw new Error(`formulas_pull_${res.status}`);
  const raw: unknown = await res.json();
  const server = Array.isArray(raw) ? raw.filter(isSavedFormula) : [];

  const byKey = new Map<string, SavedFormula>();
  for (const f of server) byKey.set(f.key, f);
  for (const f of read()) {
    const existing = byKey.get(f.key);
    if (!existing || f.ts > existing.ts) byKey.set(f.key, f);
  }
  const merged = [...byKey.values()].sort((a, b) => b.ts - a.ts).slice(0, CAP);
  write(merged);
  if (merged.length > 0) await apiMerge(merged);
}

export function useMyFormulas() {
  const list = useSyncExternalStore(subscribe, read, () => EMPTY);
  const { data: session, status } = useSession();
  const userIdRef = useRef<string | null>(null);
  useEffect(() => {
    userIdRef.current = status === "authenticated" ? session?.user?.id ?? null : null;
  }, [status, session]);

  const save = useCallback((formula: SavedFormula) => {
    // newest first; server keeps ONE row per key (newest-wins), so mirror
    // just this save — local keeps every tweak until the sign-in merge
    write([formula, ...read()]);
    if (userIdRef.current) {
      void apiMerge([formula]).catch(() => {});
    }
  }, []);

  const remove = useCallback((ts: number) => {
    const victim = read().find((f) => f.ts === ts);
    write(read().filter((f) => f.ts !== ts));
    // only clear the server copy when no tweak of the same key remains
    if (userIdRef.current && victim && !read().some((f) => f.key === victim.key)) {
      void apiRemove(victim.key).catch(() => {});
    }
  }, []);

  return { list, save, remove };
}
