/**
 * BYTE — app settings doc store (R5b Phase 3).
 *
 * Tiny typed key/value layer over the Setting table. The club gating
 * flag is deliberately DB-backed, NOT env: the owner flips it at runtime
 * from /admin/settings (PATCH /api/admin/settings/gating) and every flip
 * fires the revalidate sweep, so ISR shells re-bake with the new state.
 *
 * Contract: absent key = default (OFF). Values are strings; booleans are
 * stored as "1" / "0".
 */
import { cache } from "react";
import { db } from "@/lib/db";

export const GATING_KEY = "gating_enabled";

export const getSetting = cache(async (key: string): Promise<string | null> => {
  const row = await db.setting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? null;
});

export async function setSetting(key: string, value: string): Promise<void> {
  await db.setting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

/** Gating flag — default OFF (absent row or "0"). */
export async function isGatingEnabled(): Promise<boolean> {
  const value = await getSetting(GATING_KEY);
  return value === "1";
}

export async function setGatingEnabled(enabled: boolean): Promise<void> {
  await setSetting(GATING_KEY, enabled ? "1" : "0");
}
