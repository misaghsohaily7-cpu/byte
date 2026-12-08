"use client";

/**
 * BYTE favorites — C5-2 shelf, now TYPED and ACCOUNT-AWARE.
 *
 * Storage: guest and each account have separate typed shelves
 * (`byte:favs:v2:guest` and `byte:favs:v2:user:<id>`).
 * Older shared keys are treated as guest data and transferred to the first
 * account that signs in on this browser, then removed from the guest shelf.
 *
 * Sync policy (union-only, nothing is ever lost):
 * - Signed out → localStorage only (as before).
 * - Sign-in    → one-time per sign-in: server rows ∪ account shelf ∪ guest
 *                shelf → account shelf and server; a failed request retries
 *                on the next mount without exposing another account's shelf.
 * - Signed in  → favorites are mirrored as an idempotent desired state.
 *                Writes for the same item are serialized, so a late add
 *                cannot undo a newer remove. Local state remains the
 *                display source so the UI is instant.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import {
  favoritesStorageKey,
  GUEST_FAVORITES_STORAGE_KEY,
  LEGACY_FAVORITES_STORAGE_KEY,
  LEGACY_TYPED_FAVORITES_STORAGE_KEY,
  mergeFavoriteShelves,
} from "@/lib/favorites-storage";

export type FavType = "recipe" | "product" | "article";

export interface FavShelf {
  recipes: string[];
  products: string[];
  articles: string[];
}

const TYPE_KEYS: Record<FavType, keyof FavShelf> = {
  recipe: "recipes",
  product: "products",
  article: "articles",
};

const EMPTY_SHELF: FavShelf = { recipes: [], products: [], articles: [] };

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const cached = new Map<string, FavShelf>();

function asSlugs(x: unknown): string[] {
  return Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : [];
}

function parseShelf(parsed: unknown): FavShelf | null {
  if (typeof parsed !== "object" || parsed === null) return null;
  const o = parsed as Record<string, unknown>;
  if (typeof o.recipes === "undefined" && typeof o.products === "undefined" && typeof o.articles === "undefined") {
    return null;
  }
  return {
    recipes: asSlugs(o.recipes),
    products: asSlugs(o.products),
    articles: asSlugs(o.articles),
  };
}

function notify(storageKey: string) {
  listeners.get(storageKey)?.forEach((listener) => listener());
}

function read(storageKey: string): FavShelf {
  const existing = cached.get(storageKey);
  if (existing) return existing;
  let shelf: FavShelf = { recipes: [], products: [], articles: [] };
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      shelf = parseShelf(JSON.parse(raw)) ?? shelf;
    }

    // Old builds stored every signed-in account in one shared key. Keep that
    // historic shelf as guest data only; never copy it into every account.
    if (storageKey === GUEST_FAVORITES_STORAGE_KEY) {
      const oldTypedRaw = localStorage.getItem(LEGACY_TYPED_FAVORITES_STORAGE_KEY);
      if (oldTypedRaw) {
        try {
          shelf = mergeFavoriteShelves(shelf, parseShelf(JSON.parse(oldTypedRaw)) ?? EMPTY_SHELF);
        } catch {
          /* unreadable old typed entry — ignore it and continue migration */
        }
        localStorage.removeItem(LEGACY_TYPED_FAVORITES_STORAGE_KEY);
      }

      const legacyRaw = localStorage.getItem(LEGACY_FAVORITES_STORAGE_KEY);
      if (legacyRaw) {
        try {
          const legacy = asSlugs(JSON.parse(legacyRaw));
          if (legacy.length > 0) {
            shelf.recipes = [...new Set([...shelf.recipes, ...legacy])];
          }
        } catch {
          /* unreadable legacy entry — ignore */
        }
        localStorage.removeItem(LEGACY_FAVORITES_STORAGE_KEY);
      }
    }
  } catch {
    /* private mode / corrupted storage — start clean */
  }
  cached.set(storageKey, shelf);
  return shelf;
}

function write(storageKey: string, next: FavShelf) {
  cached.set(storageKey, next);
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    /* storage unavailable (private mode) — keep in-memory only */
  }
  notify(storageKey);
}

function subscribe(storageKey: string, listener: Listener) {
  const bucket = listeners.get(storageKey) ?? new Set<Listener>();
  bucket.add(listener);
  listeners.set(storageKey, bucket);
  return () => {
    bucket.delete(listener);
    if (bucket.size === 0) listeners.delete(storageKey);
  };
}

/** Server render (and the ssr:false shell) starts with an empty shelf. */
function getServerSnapshot(): FavShelf {
  return EMPTY_SHELF;
}

/* Multi-tab live sync: when ANOTHER tab writes a shelf (or clears it),
   the storage event fires here — drop that cache so the next read() pulls
   the fresh shelf from localStorage, then wake every hook. */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === null) {
      cached.clear();
      for (const key of listeners.keys()) notify(key);
      return;
    }
    const affectedKey =
      e.key === LEGACY_FAVORITES_STORAGE_KEY || e.key === LEGACY_TYPED_FAVORITES_STORAGE_KEY
        ? GUEST_FAVORITES_STORAGE_KEY
        : e.key;
    cached.delete(affectedKey);
    notify(affectedKey);
  });
}

/* ---------------- server mirror helpers (fire-and-forget) ---------------- */

async function apiPost(body: unknown): Promise<unknown> {
  const res = await fetch("/api/me/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`favs_sync_${res.status}`);
  return res.json();
}

function shelfToItems(shelf: FavShelf): Array<{ type: FavType; id: string }> {
  return [
    ...shelf.recipes.map((id) => ({ type: "recipe" as const, id })),
    ...shelf.products.map((id) => ({ type: "product" as const, id })),
    ...shelf.articles.map((id) => ({ type: "article" as const, id })),
  ];
}

/* Keep writes for one favorite in order. The server receives the intended
   state (`set`) rather than a toggle, so retries and concurrent clicks cannot
   accidentally reverse the user's last choice. */
const pendingFavoriteWrites = new Map<string, Promise<void>>();

function syncFavoriteState(userId: string, type: FavType, slug: string) {
  const queueKey = `${userId}:${type}:${slug}`;
  const previous = pendingFavoriteWrites.get(queueKey) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    const on = read(favoritesStorageKey(userId))[TYPE_KEYS[type]].includes(slug);
    try {
      await apiPost({ mode: "set", type, id: slug, on });
    } catch {
      // Retry with the latest local intent. Do not roll a newer click back.
      const latestOn = read(favoritesStorageKey(userId))[TYPE_KEYS[type]].includes(slug);
      await apiPost({ mode: "set", type, id: slug, on: latestOn });
    }
  });
  const settled = next.catch(() => {});
  pendingFavoriteWrites.set(queueKey, settled);
  void settled.then(() => {
    if (pendingFavoriteWrites.get(queueKey) === settled) pendingFavoriteWrites.delete(queueKey);
  });
}

interface FavoritesValue {
  /** typed shelf — recipes is the long-standing recipe-slug list */
  favorites: FavShelf;
  /** total across all three types (header ♥ badge) */
  count: number;
  isFavorite: (slug: string, type?: FavType) => boolean;
  toggleFavorite: (slug: string, type?: FavType) => void;
  clearAll: () => void;
  /** Merge legacy recipe slugs or a typed shelf into the favorites (deduped). */
  importFavorites: (input: string[] | Partial<FavShelf>) => number;
}

const FavoritesContext = createContext<FavoritesValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const userId = status === "authenticated" ? session?.user?.id : null;
  const storageKey = favoritesStorageKey(userId);
  const subscribeShelf = useCallback(
    (listener: Listener) => subscribe(storageKey, listener),
    [storageKey],
  );
  const getShelfSnapshot = useCallback(() => read(storageKey), [storageKey]);
  const shelf = useSyncExternalStore(subscribeShelf, getShelfSnapshot, getServerSnapshot);
  const mergeRanFor = useRef<string | null>(null);

  /* ---- one-time union merge on sign-in (per sign-in, per tab) ---- */
  useEffect(() => {
    if (!userId || mergeRanFor.current === userId) return;
    mergeRanFor.current = userId;

    let cancelled = false;
    void (async () => {
      try {
        const accountKey = favoritesStorageKey(userId);
        const beforePull = read(accountKey);
        const guestShelf = read(GUEST_FAVORITES_STORAGE_KEY);
        // Transfer guest favorites to the first authenticated account that
        // claims them, then clear the guest shelf so another account on this
        // device cannot inherit them.
        const initialLocal = mergeFavoriteShelves(beforePull, guestShelf);
        if (shelfToItems(guestShelf).length > 0) {
          write(accountKey, initialLocal);
          write(GUEST_FAVORITES_STORAGE_KEY, EMPTY_SHELF);
        }
        const res = await fetch("/api/me/favorites");
        if (!res.ok) throw new Error(`favs_pull_${res.status}`);
        const rows = (await res.json()) as Array<{ contentType: string; contentId: string }>;

        const serverShelf: FavShelf = { recipes: [], products: [], articles: [] };
        for (const row of rows) {
          if (row.contentType === "recipe") serverShelf.recipes.push(row.contentId);
          else if (row.contentType === "product") serverShelf.products.push(row.contentId);
          else if (row.contentType === "article") serverShelf.articles.push(row.contentId);
        }

        if (cancelled) return;

        const local = read(accountKey);
        // A removal made while GET was in flight is newer user intent than
        // the stale server row returned by that GET. Preserve it as a tombstone.
        const removedDuringPull = shelfToItems(beforePull).filter(
          ({ type, id }) => !local[TYPE_KEYS[type]].includes(id),
        );
        const removedKeys = new Set(removedDuringPull.map(({ type, id }) => `${type}:${id}`));
        const union: FavShelf = {
          recipes: [...new Set([...serverShelf.recipes, ...local.recipes])].filter((id) => !removedKeys.has(`recipe:${id}`)),
          products: [...new Set([...serverShelf.products, ...local.products])].filter((id) => !removedKeys.has(`product:${id}`)),
          articles: [...new Set([...serverShelf.articles, ...local.articles])].filter((id) => !removedKeys.has(`article:${id}`)),
        };

        write(accountKey, union);

        // Merge first, then reconcile every row from the response and any
        // in-flight removal to the latest local state using idempotent writes.
        await apiPost({ mode: "merge", items: shelfToItems(union) });
        const reconcileItems = new Map<string, { type: FavType; id: string }>();
        for (const item of [...shelfToItems(union), ...shelfToItems(serverShelf), ...removedDuringPull]) {
          reconcileItems.set(`${item.type}:${item.id}`, item);
        }
        for (const item of reconcileItems.values()) syncFavoriteState(userId, item.type, item.id);
      } catch {
        // network/DB hiccup — clear the once-flag so the next mount retries
        if (mergeRanFor.current === userId) mergeRanFor.current = null;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  /* ---- actions (optimistic local write + server mirror when signed in) ---- */

  const isFavorite = useCallback(
    (slug: string, type: FavType = "recipe") => shelf[TYPE_KEYS[type]].includes(slug),
    [shelf],
  );

  const toggleFavorite = useCallback(
    (slug: string, type: FavType = "recipe") => {
      const key = TYPE_KEYS[type];
      const current = read(storageKey);
      const has = current[key].includes(slug);
      write(storageKey, {
        ...current,
        [key]: has ? current[key].filter((s) => s !== slug) : [...current[key], slug],
      });
      if (userId) {
        syncFavoriteState(userId, type, slug);
      }
    },
    [storageKey, userId],
  );

  const clearAll = useCallback(() => {
    const prev = read(storageKey);
    write(storageKey, EMPTY_SHELF);
    if (userId) {
      void apiPost({ mode: "clear" }).catch(() => {
        const now = read(storageKey);
        // restore only if the shelf is still the cleared one
        if (now.recipes.length === 0 && now.products.length === 0 && now.articles.length === 0) {
          write(storageKey, prev);
        }
      });
    }
  }, [storageKey, userId]);

  /* Union-import both legacy recipe-only files and the typed v2 shelf. */
  const importFavorites = useCallback(
    (input: string[] | Partial<FavShelf>) => {
      const current = read(storageKey);
      const incoming: FavShelf = Array.isArray(input)
        ? { recipes: input, products: [], articles: [] }
        : {
            recipes: asSlugs(input.recipes),
            products: asSlugs(input.products),
            articles: asSlugs(input.articles),
          };
      const clean = (items: string[]) => items.filter((s) => typeof s === "string" && s.trim());
      const merged: FavShelf = {
        recipes: [...new Set([...current.recipes, ...clean(incoming.recipes)])],
        products: [...new Set([...current.products, ...clean(incoming.products)])],
        articles: [...new Set([...current.articles, ...clean(incoming.articles)])],
      };
      const addedItems = {
        recipes: merged.recipes.filter((s) => !current.recipes.includes(s)),
        products: merged.products.filter((s) => !current.products.includes(s)),
        articles: merged.articles.filter((s) => !current.articles.includes(s)),
      };
      const added = addedItems.recipes.length + addedItems.products.length + addedItems.articles.length;
      if (added > 0) {
        write(storageKey, merged);
        if (userId) {
          void apiPost({
            mode: "merge",
            items: [
              ...addedItems.recipes.map((id) => ({ type: "recipe", id })),
              ...addedItems.products.map((id) => ({ type: "product", id })),
              ...addedItems.articles.map((id) => ({ type: "article", id })),
            ],
          }).catch(() => {});
        }
      }
      return added;
    },
    [storageKey, userId],
  );

  const count = shelf.recipes.length + shelf.products.length + shelf.articles.length;

  const value = useMemo<FavoritesValue>(
    () => ({ favorites: shelf, count, isFavorite, toggleFavorite, clearAll, importFavorites }),
    [shelf, count, isFavorite, toggleFavorite, clearAll, importFavorites],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error("useFavorites must be used inside <FavoritesProvider>");
  return ctx;
}

/** Optional variant for surfaces/tests that may render without FavoritesProvider mounted. */
export function useOptionalFavorites(): FavoritesValue | null {
  return useContext(FavoritesContext);
}
