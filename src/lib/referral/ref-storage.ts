/**
 * ref-storage.ts (I7) — the sessionStorage bridge between /join and /register.
 * Pure + injectable so the persistence contract is unit-tested without a DOM.
 */
export const REF_STORAGE_KEY = "byte:ref";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function persistReferralCode(storage: StorageLike | null | undefined, code: string): void {
  if (!storage || !code) return;
  try {
    storage.setItem(REF_STORAGE_KEY, code);
  } catch {
    /* storage disabled */
  }
}

export function readReferralCode(storage: StorageLike | null | undefined): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(REF_STORAGE_KEY);
  } catch {
    return null;
  }
}
