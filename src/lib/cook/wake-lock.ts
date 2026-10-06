/**
 * wake-lock.ts (CM1) — PURE capability detect + a tiny acquire/release shape
 * with an injected navigator so it is testable and NEVER throws when the API
 * is missing (iOS Safari today).
 */

export type WakeLockSentinelLike = { release(): Promise<void> } | null;

export function wakeLockSupported(nav: {
  wakeLock?: { request?: (type: "screen") => Promise<WakeLockSentinelLike> };
} | null | undefined): boolean {
  return !!nav?.wakeLock?.request;
}

/** Request a screen wake lock; returns null when unsupported or on failure. */
export async function acquireWakeLock(
  nav: { wakeLock?: { request?: (type: "screen") => Promise<WakeLockSentinelLike> } } | null | undefined,
): Promise<WakeLockSentinelLike> {
  if (!wakeLockSupported(nav)) return null;
  try {
    return (await nav!.wakeLock!.request!("screen")) ?? null;
  } catch {
    return null;
  }
}

export async function releaseWakeLock(sentinel: WakeLockSentinelLike): Promise<void> {
  try {
    await sentinel?.release();
  } catch {
    /* already released */
  }
}
