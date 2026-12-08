/**
 * client.ts (I4) — the browser-side analytics beacon, extracted so the
 * dedupe/fire-and-forget contract is unit-tested without a DOM. `fetch` and
 * `storage` are injectable.
 */
export type ClientEntityType = "creator" | "recipe" | "article" | "product";

export function analyticsDedupeKey(entityType: ClientEntityType, entityId: string): string {
  return `byte:view:${entityType}:${entityId}`;
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/**
 * Send ONE view beacon per entity per session. Returns true when a request
 * was dispatched, false when deduped or when the send failed — it NEVER
 * throws (the page must render regardless).
 */
export async function sendViewBeacon(input: {
  entityType: ClientEntityType;
  entityId: string;
  referrer?: string | null;
  fetchImpl?: typeof fetch;
  storage?: StorageLike | null;
}): Promise<boolean> {
  if (!input.entityId) return false;

  const store =
    input.storage !== undefined
      ? input.storage
      : typeof sessionStorage !== "undefined"
        ? sessionStorage
        : null;

  if (store) {
    try {
      const key = analyticsDedupeKey(input.entityType, input.entityId);
      if (store.getItem(key)) return false;
      store.setItem(key, "1");
    } catch {
      /* private mode / storage disabled — proceed without dedupe */
    }
  }

  try {
    const doFetch = input.fetchImpl ?? fetch;
    await doFetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entityType: input.entityType,
        entityId: input.entityId,
        referrer: input.referrer ?? null,
      }),
      keepalive: true,
    });
    return true;
  } catch {
    return false;
  }
}
