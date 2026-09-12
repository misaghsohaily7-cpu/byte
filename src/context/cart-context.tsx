"use client";

/**
 * P1 — guest cart, localStorage only (NO DB — orders are 3B).
 *
 * Storage: `byte-cart-v1` = [{ slug, qty }] — qty always 1–99 (clampQty on
 * write). Same external-store shape as favorites-context, inheriting its
 * audit results: LAZY localStorage initializer (module cache read on first
 * client snapshot), SYNCHRONOUS writes, `storage`-event tab sync, and a
 * constant EMPTY server snapshot so the SSR shell renders an unbadged
 * header/zero cart and hydration NEVER mismatches — the client store flips
 * in without loss.
 *
 * "Resolve" = validate against the live catalog: slugs unpublished/removed
 * since the last visit are dropped (prune) — the /cart screen calls it with
 * the published product slugs before rendering.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { clampQty } from "@/lib/cart-math";

export interface CartItem {
  slug: string;
  qty: number;
}

const STORAGE_KEY = "byte-ca…t-v1";

type Listener = () => void;
const listeners = new Set<Listener>();
let cached: CartItem[] | null = null;

function parseItems(parsed: unknown): CartItem[] {
  if (!Array.isArray(parsed)) return [];
  const out: CartItem[] = [];
  for (const raw of parsed) {
    if (typeof raw !== "object" || raw === null) continue;
    const o = raw as Record<string, unknown>;
    if (typeof o.slug !== "string" || o.slug.length === 0) continue;
    const qty = clampQty(typeof o.qty === "number" ? o.qty : 1);
    if (!out.some((i) => i.slug === o.slug)) out.push({ slug: o.slug, qty });
  }
  return out;
}

function read(): CartItem[] {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cached = raw ? parseItems(JSON.parse(raw)) : [];
  } catch {
    cached = [];
  }
  return cached;
}

function write(next: CartItem[]) {
  cached = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable (private mode) — in-memory only */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const EMPTY: CartItem[] = [];
function getSnapshot(): CartItem[] {
  return read();
}
function getServerSnapshot(): CartItem[] {
  return EMPTY;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      cached = null; // re-read lazily
      listeners.forEach((l) => l());
    }
  });
}

interface CartValue {
  items: CartItem[];
  /** Σ qty — the header badge */
  count: number;
  qtyOf: (slug: string) => number;
  add: (slug: string, qty?: number) => void;
  remove: (slug: string) => void;
  setQty: (slug: string, qty: number) => void;
  clear: () => void;
  /** drop entries whose slug is no longer in the published catalog */
  prune: (validSlugs: ReadonlySet<string>) => void;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // first client mount: pull any stored cart so consumers agree with storage
  useEffect(() => {
    read();
    listeners.forEach((l) => l());
  }, []);

  const qtyOf = useCallback(
    (slug: string) => items.find((i) => i.slug === slug)?.qty ?? 0,
    [items],
  );

  const add = useCallback((slug: string, qty = 1) => {
    const current = read();
    const idx = current.findIndex((i) => i.slug === slug);
    if (idx >= 0) {
      const next = [...current];
      next[idx] = { slug, qty: clampQty(next[idx].qty + qty) };
      write(next);
    } else {
      write([...current, { slug, qty: clampQty(qty) }]);
    }
  }, []);

  const remove = useCallback((slug: string) => {
    write(read().filter((i) => i.slug !== slug));
  }, []);

  const setQty = useCallback((slug: string, qty: number) => {
    const current = read();
    const idx = current.findIndex((i) => i.slug === slug);
    if (idx < 0) return;
    if (!Number.isFinite(qty) || Math.round(qty) < 1) {
      write(current.filter((i) => i.slug !== slug));
      return;
    }
    const next = [...current];
    next[idx] = { slug, qty: clampQty(qty) };
    write(next);
  }, []);

  const clear = useCallback(() => write([]), []);

  const prune = useCallback((validSlugs: ReadonlySet<string>) => {
    const current = read();
    const kept = current.filter((i) => validSlugs.has(i.slug));
    if (kept.length !== current.length) write(kept);
  }, []);

  const count = useMemo(() => items.reduce((s, i) => s + i.qty, 0), [items]);

  const value = useMemo<CartValue>(
    () => ({ items, count, qtyOf, add, remove, setQty, clear, prune }),
    [items, count, qtyOf, add, remove, setQty, clear, prune],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
