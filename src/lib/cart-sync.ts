import { clampQty } from "@/lib/cart-math";

export type SyncedCartItem = { slug: string; qty: number; unitPriceToman?: string | null };

export type CartIntent =
  | { action: "add"; requestId: string; slug: string; qty: number; unitPriceToman?: string | null }
  | { action: "set"; requestId: string; slug: string; qty: number }
  | { action: "accept-price"; requestId: string; slug: string; expectedPriceToman: string }
  | { action: "remove"; requestId: string; slug: string }
  | { action: "clear"; requestId: string }
  | { action: "merge"; requestId: string; items: SyncedCartItem[] };

export type CartSnapshot = { revision: number; items: SyncedCartItem[]; ignoredSlugs?: string[] };

/** Keep one valid slug per line and clamp to the storefront quantity contract. */
export function normalizeCartItems(value: unknown): SyncedCartItem[] {
  if (!Array.isArray(value)) return [];
  const normalized = new Map<string, SyncedCartItem>();
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    if (typeof row.slug !== "string") continue;
    const slug = row.slug.trim();
    if (!slug || slug.length > 120) continue;
    const qty = clampQty(typeof row.qty === "number" ? row.qty : 1);
    const hasValidPrice = row.unitPriceToman === null ||
      (typeof row.unitPriceToman === "string" && /^[0-9]{1,15}$/.test(row.unitPriceToman) && BigInt(row.unitPriceToman) > BigInt(0));
    const previous = normalized.get(slug);
    normalized.set(slug, {
      slug,
      qty: Math.min(99, (previous?.qty ?? 0) + qty),
      ...(previous && Object.hasOwn(previous, "unitPriceToman")
        ? { unitPriceToman: previous.unitPriceToman }
        : hasValidPrice ? { unitPriceToman: row.unitPriceToman as string | null } : {}),
    });
  }
  return [...normalized.values()];
}

/** Guest + account merge adds quantities once; server receipts make retries idempotent. */
export function mergeCartItems(
  account: SyncedCartItem[],
  guest: SyncedCartItem[],
): SyncedCartItem[] {
  const result = new Map(account.map((item) => [item.slug, { ...item, qty: clampQty(item.qty) }]));
  for (const item of guest) {
    const existing = result.get(item.slug);
    if (existing) {
      result.set(item.slug, {
        ...existing,
        qty: Math.min(99, existing.qty + clampQty(item.qty)),
        ...(Object.hasOwn(existing, "unitPriceToman") || !Object.hasOwn(item, "unitPriceToman")
          ? {}
          : { unitPriceToman: item.unitPriceToman }),
      });
    } else {
      result.set(item.slug, { ...item, qty: clampQty(item.qty) });
    }
  }
  return [...result.values()];
}

/**
 * If a guest adds items while its sign-in merge is in flight, return only the
 * positive delta. Decreases are not propagated as account-cart removals.
 */
export function cartDeltaAfterMerge(current: SyncedCartItem[], sent: SyncedCartItem[]): SyncedCartItem[] {
  const sentItems = new Map(sent.map((item) => [item.slug, item]));
  return current.flatMap((item) => {
    const delta = item.qty - (sentItems.get(item.slug)?.qty ?? 0);
    return delta > 0
      ? [{ ...item, qty: Math.min(99, delta) }]
      : [];
  });
}

/** Apply a queued cart intent to the local display snapshot. */
export function applyCartIntent(items: SyncedCartItem[], intent: CartIntent): SyncedCartItem[] {
  const next = new Map(normalizeCartItems(items).map((item) => [item.slug, item]));
  switch (intent.action) {
    case "add": {
      const existing = next.get(intent.slug);
      next.set(intent.slug, existing
        ? { ...existing, qty: Math.min(99, existing.qty + intent.qty) }
        : { slug: intent.slug, qty: intent.qty, ...(Object.hasOwn(intent, "unitPriceToman") ? { unitPriceToman: intent.unitPriceToman } : {}) });
      break;
    }
    case "set":
      if (intent.qty <= 0) next.delete(intent.slug);
      else {
        const existing = next.get(intent.slug);
        next.set(intent.slug, existing
          ? { ...existing, qty: Math.min(99, intent.qty) }
          : { slug: intent.slug, qty: Math.min(99, intent.qty) });
      }
      break;
    case "accept-price":
      // Explicit confirmation is persisted by the server. Local account
      // replay cannot infer a canonical price and waits for its response.
      break;
    case "remove":
      next.delete(intent.slug);
      break;
    case "clear":
      next.clear();
      break;
    case "merge":
      return mergeCartItems([...next.values()], intent.items);
  }
  return [...next.values()];
}

/**
 * Build deterministic follow-up intents when the guest shelf changed while
 * its initial merge was in flight. Positive deltas add; decreases adjust the
 * merged quantity relative to the acknowledged server response.
 */
export function cartMergeReconciliation(
  server: SyncedCartItem[],
  sentGuest: SyncedCartItem[],
  currentGuest: SyncedCartItem[],
): Array<Omit<Extract<CartIntent, { action: "add" | "set" }>, "requestId">> {
  const serverQty = new Map(server.map(({ slug, qty }) => [slug, qty]));
  const sentQty = new Map(sentGuest.map(({ slug, qty }) => [slug, qty]));
  const currentQty = new Map(currentGuest.map(({ slug, qty }) => [slug, qty]));
  const slugs = new Set([...sentQty.keys(), ...currentQty.keys()]);
  const intents: Array<Omit<Extract<CartIntent, { action: "add" | "set" }>, "requestId">> = [];
  for (const slug of slugs) {
    const delta = (currentQty.get(slug) ?? 0) - (sentQty.get(slug) ?? 0);
    if (delta > 0) {
      intents.push({ action: "add", slug, qty: Math.min(99, delta) });
    }
    else if (delta < 0) intents.push({ action: "set", slug, qty: Math.max(0, (serverQty.get(slug) ?? 0) + delta) });
  }
  return intents;
}
