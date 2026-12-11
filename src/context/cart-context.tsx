"use client";

/**
 * Guest cart stays in the historic localStorage key. After sign-in, the
 * account cart is pulled from the server and guest items are merged through
 * durable idempotent intents. Account writes stay optimistic while a
 * per-account queue retries the same request id on transient failures.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import { clampQty } from "@/lib/cart-math";
import {
  applyCartIntent,
  cartMergeReconciliation,
  normalizeCartItems,
  type CartIntent,
  type CartSnapshot,
  type CartVariantSelection,
  type SyncedCartItem,
} from "@/lib/cart-sync";

export type CartItem = SyncedCartItem;

const GUEST_STORAGE_KEY = "byte-cart-v1";
const VARIANTS_STORAGE_KEY = "byte-cart-variants-v1";
const accountStorageKey = (userId: string) => `byte-cart-v1:user:${encodeURIComponent(userId)}`;
const queueStorageKey = (userId: string) => `byte-cart-v1:pending:${encodeURIComponent(userId)}`;
const mergeStorageKey = (userId: string) => `byte-cart-v1:merge:${encodeURIComponent(userId)}`;

let memoryVariants: Record<string, CartVariantSelection> = {};

function readVariantSelections(): Record<string, CartVariantSelection> {
  try {
    const raw = localStorage.getItem(VARIANTS_STORAGE_KEY);
    if (!raw) return memoryVariants;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return memoryVariants;
    const clean: Record<string, CartVariantSelection> = {};
    for (const [slug, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val !== "object" || val === null) continue;
      const entry = val as Record<string, unknown>;
      if (typeof entry.variantId !== "string" || !entry.variantId.trim()) continue;
      clean[slug] = {
        variantId: entry.variantId.trim(),
        ...(typeof entry.variantNameFa === "string" && entry.variantNameFa.trim() ? { variantNameFa: entry.variantNameFa.trim() } : {}),
        ...(typeof entry.variantNameEn === "string" && entry.variantNameEn.trim() ? { variantNameEn: entry.variantNameEn.trim() } : {}),
        ...(typeof entry.variantPriceToman === "string" && /^[0-9]{1,15}$/.test(entry.variantPriceToman) ? { variantPriceToman: entry.variantPriceToman } : {}),
      };
    }
    memoryVariants = clean;
    return clean;
  } catch {
    return memoryVariants;
  }
}

function writeVariantSelections(next: Record<string, CartVariantSelection>) {
  memoryVariants = next;
  try {
    if (Object.keys(next).length > 0) {
      localStorage.setItem(VARIANTS_STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(VARIANTS_STORAGE_KEY);
    }
  } catch {
    /* storage unavailable — keep in-memory map */
  }
}

function hydrateVariantMetadata(items: CartItem[]): CartItem[] {
  const selections = readVariantSelections();
  if (Object.keys(selections).length === 0) return items;
  return items.map((item) => {
    if (item.variantId) return item;
    const selected = selections[item.slug];
    if (!selected) return item;
    return {
      ...item,
      variantId: selected.variantId,
      ...(selected.variantNameFa ? { variantNameFa: selected.variantNameFa } : {}),
      ...(selected.variantNameEn ? { variantNameEn: selected.variantNameEn } : {}),
      ...(selected.variantPriceToman ? { variantPriceToman: selected.variantPriceToman } : {}),
    };
  });
}

function saveVariantSelectionForSlug(slug: string, selection: CartVariantSelection | null) {
  const current = { ...readVariantSelections() };
  if (selection) current[slug] = selection;
  else delete current[slug];
  writeVariantSelections(current);
}

type PendingMerge = {
  intent: Extract<CartIntent, { action: "merge" }>;
  sentGuest: SyncedCartItem[];
  mergedSnapshot: CartSnapshot | null;
  reconciledGuest: SyncedCartItem[] | null;
};

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const cached = new Map<string, CartItem[]>();
const accountTasks = new Map<string, Promise<unknown>>();
const memoryQueues = new Map<string, CartIntent[]>();
const memoryMerges = new Map<string, PendingMerge>();

function notify(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

function read(key: string): CartItem[] {
  const existing = cached.get(key);
  if (existing) return existing;
  let items: CartItem[] = [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) items = normalizeCartItems(JSON.parse(raw));
  } catch {
    /* corrupt/private storage — continue with an in-memory cart */
  }
  cached.set(key, items);
  return items;
}

function write(key: string, items: CartItem[]) {
  const normalized = hydrateVariantMetadata(normalizeCartItems(items));
  cached.set(key, normalized);
  try {
    localStorage.setItem(key, JSON.stringify(normalized));
  } catch {
    /* storage unavailable — preserve the current tab's in-memory cart */
  }
  notify(key);
}

function subscribe(key: string, listener: Listener) {
  const bucket = listeners.get(key) ?? new Set<Listener>();
  bucket.add(listener);
  listeners.set(key, bucket);
  return () => {
    bucket.delete(listener);
    if (bucket.size === 0) listeners.delete(key);
  };
}

const EMPTY: CartItem[] = [];
function getServerSnapshot(): CartItem[] {
  return EMPTY;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === null) {
      cached.clear();
      for (const key of listeners.keys()) notify(key);
      return;
    }
    cached.delete(event.key);
    notify(event.key);
  });
}

function newRequestId(): string {
  return crypto.randomUUID();
}

function parseSnapshot(value: unknown): CartSnapshot {
  if (typeof value !== "object" || value === null) throw new Error("cart_invalid_snapshot");
  const row = value as Record<string, unknown>;
  return {
    revision: typeof row.revision === "number" && Number.isFinite(row.revision) ? row.revision : 0,
    items: normalizeCartItems(row.items),
    ignoredSlugs: Array.isArray(row.ignoredSlugs)
      ? row.ignoredSlugs.filter((slug): slug is string => typeof slug === "string")
      : [],
  };
}

function readPending(userId: string): CartIntent[] {
  try {
    const value = JSON.parse(localStorage.getItem(queueStorageKey(userId)) ?? "[]");
    if (Array.isArray(value)) {
      memoryQueues.set(userId, value as CartIntent[]);
      return value as CartIntent[];
    }
  } catch {
    return memoryQueues.get(userId) ?? [];
  }
  return memoryQueues.get(userId) ?? [];
}

function writePending(userId: string, intents: CartIntent[]) {
  memoryQueues.set(userId, intents);
  try {
    if (intents.length) localStorage.setItem(queueStorageKey(userId), JSON.stringify(intents));
    else localStorage.removeItem(queueStorageKey(userId));
  } catch {
    /* the account request is still attempted; server stays authoritative */
  }
}

function readMerge(userId: string): PendingMerge | null {
  try {
    const raw = localStorage.getItem(mergeStorageKey(userId));
    if (!raw) {
      memoryMerges.delete(userId);
      return null;
    }
    const value = JSON.parse(raw) as PendingMerge;
    if (value?.intent?.action !== "merge" || typeof value.intent.requestId !== "string") return null;
    return {
      intent: value.intent,
      sentGuest: normalizeCartItems(value.sentGuest),
      mergedSnapshot: value.mergedSnapshot ? parseSnapshot(value.mergedSnapshot) : null,
      reconciledGuest: value.reconciledGuest ? normalizeCartItems(value.reconciledGuest) : null,
    };
  } catch {
    return memoryMerges.get(userId) ?? null;
  }
}

function writeMerge(userId: string, merge: PendingMerge | null) {
  if (merge) memoryMerges.set(userId, merge);
  else memoryMerges.delete(userId);
  try {
    if (merge) localStorage.setItem(mergeStorageKey(userId), JSON.stringify(merge));
    else localStorage.removeItem(mergeStorageKey(userId));
  } catch {
    /* keep guest data intact if the durable merge receipt cannot be saved */
  }
}

async function fetchSnapshot(): Promise<CartSnapshot> {
  const response = await fetch("/api/me/cart", { cache: "no-store" });
  if (!response.ok) throw new Error(`cart_pull_${response.status}`);
  return parseSnapshot(await response.json());
}

class CartRequestError extends Error {
  constructor(readonly status: number, readonly code: string, readonly currentPriceToman?: string) {
    super(`cart_push_${status}:${code}`);
  }
}

async function postIntent(intent: CartIntent): Promise<CartSnapshot> {
  const requestBody = intent.action === "add"
    ? { action: intent.action, requestId: intent.requestId, slug: intent.slug, qty: intent.qty }
    : intent.action === "merge"
      ? {
          action: intent.action,
          requestId: intent.requestId,
          items: intent.items.map(({ slug, qty, unitPriceToman }) => ({
            slug,
            qty,
            ...(unitPriceToman !== undefined ? { unitPriceToman } : {}),
          })),
        }
      : intent;
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  };
  let response: Response;
  try {
    response = await fetch("/api/me/cart", init);
  } catch {
    response = await fetch("/api/me/cart", init);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const code = typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "unknown";
    const currentPriceToman = typeof payload === "object" && payload !== null && "currentPriceToman" in payload && typeof payload.currentPriceToman === "string" && /^[0-9]{1,15}$/.test(payload.currentPriceToman)
      ? payload.currentPriceToman
      : undefined;
    throw new CartRequestError(response.status, code, currentPriceToman);
  }
  return parseSnapshot(payload);
}

function replay(items: CartItem[], intents: CartIntent[]): CartItem[] {
  return intents.reduce<CartItem[]>((current, intent) => applyCartIntent(current, intent), items);
}

function queueAccountTask<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const previous = accountTasks.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const settled = next.catch(() => undefined);
  accountTasks.set(userId, settled);
  void settled.then(() => {
    if (accountTasks.get(userId) === settled) accountTasks.delete(userId);
  });
  return next;
}

async function flushPendingDirect(userId: string, initial?: CartSnapshot): Promise<CartSnapshot> {
  let snapshot = initial ?? await fetchSnapshot();
  let pending = readPending(userId);
  while (pending.length) {
    const intent = pending[0];
    try {
      snapshot = await postIntent(intent); // postIntent retries with the same durable requestId
    } catch (error) {
      // Stale quantity/price intents must not block a later remove, clear, or
      // explicit confirmation. Refresh and let the UI show the server state.
      if (
        !(error instanceof CartRequestError) || error.status !== 409 ||
        !["cart_item_unavailable", "price_review_required", "cart_item_missing"].includes(error.code)
      ) throw error;
      snapshot = await fetchSnapshot();
    }
    pending = readPending(userId).filter((queued) => queued.requestId !== intent.requestId);
    writePending(userId, pending);
    write(accountStorageKey(userId), replay(snapshot.items, pending));
  }
  write(accountStorageKey(userId), snapshot.items);
  return snapshot;
}

async function synchronizeAccount(userId: string): Promise<void> {
  await queueAccountTask(userId, async () => {
    let snapshot = await flushPendingDirect(userId);
    let merge = readMerge(userId);
    const guestKey = GUEST_STORAGE_KEY;
    const guest = normalizeCartItems(read(guestKey));

    if (!merge && guest.length) {
      merge = {
        intent: { action: "merge", requestId: newRequestId(), items: guest },
        sentGuest: guest,
        mergedSnapshot: null,
        reconciledGuest: null,
      };
      writeMerge(userId, merge);
      if (!readMerge(userId)) throw new Error("cart_merge_not_persisted");
    }

    if (merge) {
      if (!merge.mergedSnapshot) {
        snapshot = await postIntent(merge.intent);
        merge = { ...merge, mergedSnapshot: snapshot };
        writeMerge(userId, merge);
      }

      // Reconcile changes made in another tab while the merge request was in
      // flight. Persist the exact follow-up intents before sending them.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const currentGuest = normalizeCartItems(read(guestKey));
        const baselineGuest = merge.reconciledGuest ?? merge.sentGuest;
        if (sameCart(currentGuest, baselineGuest)) {
          write(guestKey, []);
          writeMerge(userId, null);
          break;
        }

        const intents = cartMergeReconciliation(snapshot.items, baselineGuest, currentGuest)
          .map((intent) => ({ ...intent, requestId: newRequestId() } as CartIntent));
        merge = { ...merge, reconciledGuest: currentGuest };
        writeMerge(userId, merge);
        if (intents.length) {
          writePending(userId, [...readPending(userId), ...intents]);
          write(accountStorageKey(userId), replay(snapshot.items, readPending(userId)));
          snapshot = await flushPendingDirect(userId, snapshot);
        }

        if (sameCart(normalizeCartItems(read(guestKey)), currentGuest)) {
          write(guestKey, []);
          writeMerge(userId, null);
          break;
        }
      }

      // Do not expose the account cart until every guest item is safely moved.
      if (readMerge(userId)) throw new Error("cart_merge_still_changing");
    }

    snapshot = await flushPendingDirect(userId, snapshot);
    write(accountStorageKey(userId), snapshot.items);
  });
}

function sameCart(left: SyncedCartItem[], right: SyncedCartItem[]): boolean {
  if (left.length !== right.length) return false;
  const rightMap = new Map(right.map(({ slug, qty }) => [slug, qty]));
  return left.every(({ slug, qty }) => rightMap.get(slug) === qty);
}

function enqueueAccountIntent(userId: string, intent: CartIntent) {
  const pending = readPending(userId);
  writePending(userId, [...pending, intent]);
  write(accountStorageKey(userId), replay(read(accountStorageKey(userId)), [intent]));
  void queueAccountTask(userId, () => flushPendingDirect(userId)).catch(() => {
    // Durable request remains queued; reconnect/focus will retry the same ID.
  });
}

interface CartValue {
  items: CartItem[];
  /** Σ qty — the header badge */
  count: number;
  qtyOf: (slug: string) => number;
  add: (slug: string, qty?: number, unitPriceToman?: string | null, variant?: CartVariantSelection | null) => void;
  selectVariant: (slug: string, variant: CartVariantSelection | null) => void;
  confirmPrice: (slug: string, currentPriceToman: string, variantId?: string | null) => Promise<{ accepted: boolean; currentPriceToman?: string }>;
  remove: (slug: string) => void;
  setQty: (slug: string, qty: number) => void;
  clear: () => void;
  prune: (validSlugs: ReadonlySet<string>) => void;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const userId = status === "authenticated" ? session?.user?.id ?? null : null;
  const [readyUserId, setReadyUserId] = useState<string | null>(null);
  const activeAccountId = userId && readyUserId === userId ? userId : null;
  const storageKey = activeAccountId ? accountStorageKey(activeAccountId) : GUEST_STORAGE_KEY;
  const subscribeShelf = useCallback((listener: Listener) => subscribe(storageKey, listener), [storageKey]);
  const getShelfSnapshot = useCallback(() => read(storageKey), [storageKey]);
  const items = useSyncExternalStore(subscribeShelf, getShelfSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void synchronizeAccount(userId).then(() => {
      if (!cancelled) setReadyUserId(userId);
    }).catch(() => {
      // Keep showing the guest shelf and retry on focus/online; never reveal a
      // stale account cache as though it had been synchronized.
    });
    const retry = () => {
      if (document.visibilityState === "visible") {
        void synchronizeAccount(userId).then(() => {
          if (!cancelled) setReadyUserId(userId);
        }).catch(() => {});
      }
    };
    window.addEventListener("focus", retry);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", retry);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [userId]);

  // Refresh active accounts across devices, then replay any durable local
  // operations that have not yet been acknowledged by the server.
  useEffect(() => {
    if (!activeAccountId) return;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void queueAccountTask(activeAccountId, async () => {
        const snapshot = await fetchSnapshot();
        await flushPendingDirect(activeAccountId, snapshot);
      }).catch(() => {});
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [activeAccountId]);

  const qtyOf = useCallback((slug: string) => items.find((item) => item.slug === slug)?.qty ?? 0, [items]);

  const applyLocal = useCallback((intent: CartIntent) => {
    if (activeAccountId) enqueueAccountIntent(activeAccountId, intent);
    else write(GUEST_STORAGE_KEY, applyCartIntent(read(GUEST_STORAGE_KEY), intent));
  }, [activeAccountId]);

  const add = useCallback(
    (slug: string, qty = 1, unitPriceToman: string | null = null, variant: CartVariantSelection | null = null) => {
      if (variant) {
        saveVariantSelectionForSlug(slug, {
          ...variant,
          variantPriceToman: variant.variantPriceToman ?? unitPriceToman ?? null,
        });
      }
      applyLocal({
        action: "add",
        requestId: newRequestId(),
        slug,
        qty: clampQty(qty),
        unitPriceToman,
        ...(variant
          ? {
              variantId: variant.variantId,
              variantNameFa: variant.variantNameFa ?? null,
              variantNameEn: variant.variantNameEn ?? null,
              variantPriceToman: variant.variantPriceToman ?? unitPriceToman ?? null,
            }
          : {}),
      });
    },
    [applyLocal],
  );

  const selectVariant = useCallback(
    (slug: string, variant: CartVariantSelection | null) => {
      saveVariantSelectionForSlug(slug, variant);
      const current = read(storageKey);
      const updated = current.map((item) => {
        if (item.slug !== slug) return item;
        const base = {
          slug: item.slug,
          qty: item.qty,
          ...(Object.hasOwn(item, "unitPriceToman") ? { unitPriceToman: item.unitPriceToman } : {}),
        };
        if (!variant) return base;
        return {
          ...base,
          variantId: variant.variantId,
          ...(variant.variantNameFa ? { variantNameFa: variant.variantNameFa } : {}),
          ...(variant.variantNameEn ? { variantNameEn: variant.variantNameEn } : {}),
          ...(variant.variantPriceToman ? { variantPriceToman: variant.variantPriceToman } : {}),
        };
      });
      write(storageKey, updated);
    },
    [storageKey],
  );

  const confirmPrice = useCallback(async (slug: string, currentPriceToman: string, variantId?: string | null): Promise<{ accepted: boolean; currentPriceToman?: string }> => {
    if (!/^[0-9]{1,15}$/.test(currentPriceToman) || BigInt(currentPriceToman) <= BigInt(0)) return { accepted: false };
    if (variantId) {
      let currentVariantPrice: string | undefined;
      try {
        const response = await fetch("/api/shop/cart-status", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slugs: [slug] }),
        });
        if (!response.ok) return { accepted: false };
        const payload = (await response.json()) as {
          items?: Array<{
            slug?: unknown;
            available?: unknown;
            variants?: Array<{ id?: unknown; available?: unknown; priceToman?: unknown; nameFa?: unknown; nameEn?: unknown }>;
          }>;
        };
        const status = payload.items?.find((item) => item.slug === slug);
        const variantStatus = status?.variants?.find((v) => v.id === variantId);
        currentVariantPrice =
          typeof variantStatus?.priceToman === "string" && /^[0-9]{1,15}$/.test(variantStatus.priceToman)
            ? variantStatus.priceToman
            : undefined;
        if (variantStatus?.available !== true || currentVariantPrice !== currentPriceToman) {
          return { accepted: false, ...(currentVariantPrice ? { currentPriceToman: currentVariantPrice } : {}) };
        }
        const existingSelection = readVariantSelections()[slug];
        saveVariantSelectionForSlug(slug, {
          variantId,
          variantNameFa:
            typeof variantStatus.nameFa === "string" ? variantStatus.nameFa : existingSelection?.variantNameFa,
          variantNameEn:
            typeof variantStatus.nameEn === "string" ? variantStatus.nameEn : existingSelection?.variantNameEn,
          variantPriceToman: currentVariantPrice,
        });
        const current = read(storageKey);
        write(
          storageKey,
          current.map((item) =>
            item.slug === slug
              ? { ...item, variantId, variantPriceToman: currentVariantPrice! }
              : item,
          ),
        );
        return { accepted: true };
      } catch {
        return { accepted: false };
      }
    }
    if (!activeAccountId) {
      // Guest carts have no server-side line to update, but still require a
      // fresh server check before the user confirms a displayed price.
      let currentPrice: string | undefined;
      try {
        const response = await fetch("/api/shop/cart-status", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slugs: [slug] }),
        });
        if (!response.ok) return { accepted: false };
        const payload = await response.json() as { items?: Array<{ slug?: unknown; available?: unknown; priceToman?: unknown }> };
        const status = payload.items?.find((item) => item.slug === slug);
        currentPrice = typeof status?.priceToman === "string" && /^[0-9]{1,15}$/.test(status.priceToman)
          ? status.priceToman
          : undefined;
        if (status?.available !== true || currentPrice !== currentPriceToman) {
          return { accepted: false, ...(currentPrice ? { currentPriceToman: currentPrice } : {}) };
        }
      } catch {
        return { accepted: false };
      }
      const current = read(GUEST_STORAGE_KEY);
      if (!current.some((item) => item.slug === slug)) return { accepted: false };
      write(GUEST_STORAGE_KEY, current.map((item) => item.slug === slug
        ? { ...item, unitPriceToman: currentPrice! }
        : item));
      return { accepted: true };
    }
    try {
      await queueAccountTask(activeAccountId, async () => {
        const snapshot = await postIntent({ action: "accept-price", requestId: newRequestId(), slug, expectedPriceToman: currentPriceToman });
        write(accountStorageKey(activeAccountId), snapshot.items);
      });
      return { accepted: true };
    } catch (error) {
      return { accepted: false, ...(error instanceof CartRequestError && error.currentPriceToman ? { currentPriceToman: error.currentPriceToman } : {}) };
    }
  }, [activeAccountId, storageKey]);

  const remove = useCallback((slug: string) => {
    saveVariantSelectionForSlug(slug, null);
    applyLocal({ action: "remove", requestId: newRequestId(), slug });
  }, [applyLocal]);

  const setQty = useCallback((slug: string, qty: number) => {
    const normalized = Number.isFinite(qty) ? Math.round(qty) : 0;
    if (normalized <= 0) saveVariantSelectionForSlug(slug, null);
    applyLocal({ action: "set", requestId: newRequestId(), slug, qty: Math.min(99, Math.max(0, normalized)) });
  }, [applyLocal]);

  const clear = useCallback(() => {
    writeVariantSelections({});
    applyLocal({ action: "clear", requestId: newRequestId() });
  }, [applyLocal]);

  const prune = useCallback((validSlugs: ReadonlySet<string>) => {
    const current = read(storageKey);
    const invalid = current.filter((item) => !validSlugs.has(item.slug));
    if (!activeAccountId) {
      if (invalid.length) write(GUEST_STORAGE_KEY, current.filter((item) => validSlugs.has(item.slug)));
      return;
    }
    invalid.forEach((item) => enqueueAccountIntent(activeAccountId, { action: "remove", requestId: newRequestId(), slug: item.slug }));
  }, [activeAccountId, storageKey]);

  const count = useMemo(() => items.reduce((sum, item) => sum + item.qty, 0), [items]);
  const value = useMemo<CartValue>(
    () => ({ items, count, qtyOf, add, selectVariant, confirmPrice, remove, setQty, clear, prune }),
    [items, count, qtyOf, add, selectVariant, confirmPrice, remove, setQty, clear, prune],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside <CartProvider>");
  return context;
}

/** Optional variant for components/SSR tests that may render outside CartProvider. */
export function useOptionalCart(): CartValue | null {
  return useContext(CartContext);
}
