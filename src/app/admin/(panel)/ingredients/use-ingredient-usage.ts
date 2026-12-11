"use client";

/**
 * use-ingredient-usage.ts — Rail E7: fetch the impact drill-down for the
 * ingredient a dialog is currently open on. Keyed by id (null = closed, which
 * reports empty without a request). The loaded payload remembers WHICH id it
 * belongs to, so `loading` is DERIVED (loaded.id !== id) instead of being set
 * synchronously — a fast dialog switch can never paint stale rows.
 */
import { useEffect, useState } from "react";

import type { IngredientUsageItem } from "@/lib/repositories/taxonomy";

export type IngredientUsageState = {
  items: IngredientUsageItem[];
  loading: boolean;
  error: boolean;
};

const CLEAR: IngredientUsageState = { items: [], loading: false, error: false };

type Loaded = { id: string; items: IngredientUsageItem[]; error: boolean };

export function useIngredientUsage(id: string | null): IngredientUsageState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetch(`/api/admin/ingredients/${encodeURIComponent(id)}/usage`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as { usage?: IngredientUsageItem[] };
      })
      .then((data) => {
        if (!controller.signal.aborted) setLoaded({ id, items: data.usage ?? [], error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ id, items: [], error: true });
      });
    return () => {
      controller.abort();
    };
  }, [id]);

  if (!id) return CLEAR;
  if (loaded && loaded.id === id) {
    return { items: loaded.items, loading: false, error: loaded.error };
  }
  return { items: [], loading: true, error: false };
}
