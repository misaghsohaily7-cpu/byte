"use client";

/**
 * BYTE favorites — C5-2 shelf, now TYPED and ACCOUNT-AWARE.
 *
 * Storage: `byte:favs:v2` = { recipes, products, articles } (string slug arrays).
 * Decision D: legacy `byte:favs` (a plain string[] of recipe slugs) is
 * auto-upgraded on first read — its slugs land under `recipes`, the old key
 * is removed. Idempotent: a stray legacy key is union-merged, never lost.
 *
 * Sync policy (union-only, nothing is ever lost):
 * - Signed out → localStorage only (as before).
 * - Sign-in    → one-time per sign-in: server rows ∪ local shelf → written
 *                back to both (flag `byte:sync:favs:<userId>` in
 *                sessionStorage; retried on next load if the fetch failed).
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

export type FavType = "recipe" | "product" | "article";

export interface FavShelf {
  recipes: string[];
  products: string[];
  articles: string[];
}

const STORAGE_KEY = "byte:favs:v2";
const LEGACY_KEY = "byte:favs";

const TYPE_KEYS: Record<FavType, keyof FavShelf> = {
  recipe: "recipes",
  product: "products",
  article: "articles",
};

const EMPTY_SHELF: FavShelf = { recipes: [], products: [], articles: [] };

type Listener = () => void;
const listeners = new Set<Listener>();
let cached: FavShelf | null = null;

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

function read(): FavShelf {
  if (cached) return cached;
  let shelf: FavShelf = { recipes: [], products: [], articles: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      shelf = parseShelf(JSON.parse(raw)) ?? shelf;
    }
    /* Decision D — legacy auto-upgrade (union-merge, then drop the old key) */
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      try {
        const legacy = asSlugs(JSON.parse(legacyRaw));
        if (legacy.length > 0) {
          shelf.recipes = [...new Set([...shelf.recipes, ...legacy])];
        }
      } catch {
        /* unreadable legacy entry — ignore */
      }
      localStorage.removeItem(LEGACY_KEY);
    }
  } catch {
    /* private mode / corrupted v2 — start clean */
  }
  cached = shelf;
  return shelf;
}

function write(next: FavShelf) {
  cached = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable (private mode) — keep in-memory only */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): FavShelf {
  return read();
}

/** Server render (and the ssr:false shell) starts with an empty shelf. */
function getServerSnapshot(): FavShelf {
  return EMPTY_SHELF;
}

/* Multi-tab live sync: when ANOTHER tab writes the shelf (or clears it),
   the storage event fires here — drop the cache so the next read() pulls
   the fresh shelf from localStorage, then wake every hook. */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== null && e.key !== STORAGE_KEY && e.key !== LEGACY_KEY) return;
    cached = null;
    listeners.forEach((l) => l());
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
    const on = read()[TYPE_KEYS[type]].includes(slug);
    try {
      await apiPost({ mode: "set", type, id: slug, on });
    } catch {
      // Retry with the latest local intent. Do not roll a newer click back.
      const latestOn = read()[TYPE_KEYS[type]].includes(slug);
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
  const shelf = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const { data: session, status } = useSession();
  const userId = status === "authenticated" ? session?.user?.id : null;
  const mergeRanFor = useRef<string | null>(null);

  /* ---- one-time union merge on sign-in (per sign-in, per tab) ---- */
  useEffect(() => {
    if (!userId || mergeRanFor.current === userId) return;
    mergeRanFor.current = userId;

    let cancelled = false;
    void (async () => {
      try {
        const beforePull = read();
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

        const local = read();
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

        write(union);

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
      const current = read();
      const has = current[key].includes(slug);
      write({
        ...current,
        [key]: has ? current[key].filter((s) => s !== slug) : [...current[key], slug],
      });
      if (userId) {
        syncFavoriteState(userId, type, slug);
      }
    },
    [userId],
  );

  const clearAll = useCallback(() => {
    const prev = read();
    write({ recipes: [], products: [], articles: [] });
    if (userId) {
      void apiPost({ mode: "clear" }).catch(() => {
        const now = read();
        // restore only if the shelf is still the cleared one
        if (now.recipes.length === 0 && now.products.length === 0 && now.articles.length === 0) {
          write(prev);
        }
      });
    }
  }, [userId]);

  /* Union-import both legacy recipe-only files and the typed v2 shelf. */
  const importFavorites = useCallback(
    (input: string[] | Partial<FavShelf>) => {
      const current = read();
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
        write(merged);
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
    [userId],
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
