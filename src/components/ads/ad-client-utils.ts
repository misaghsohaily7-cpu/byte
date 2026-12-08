"use client";

import { useContext, useEffect, useSyncExternalStore } from "react";
import { SessionContext } from "next-auth/react";

const sentImpressions = new Set<string>();

/**
 * Fires a single best-effort impression beacon per `(kind, id)` per page session.
 */
export function trackAdOrSponsorImpression(kind: "ad" | "sponsor", id: string): void {
  if (typeof window === "undefined") return;
  const trimmed = id.trim();
  if (!trimmed) return;
  const dedupeKey = `${kind}:${trimmed}`;
  if (sentImpressions.has(dedupeKey)) return;
  sentImpressions.add(dedupeKey);

  const payload = JSON.stringify({ kind, id: trimmed });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/ads/impression", blob)) return;
    }
  } catch {
    /* fallback to keepalive fetch below */
  }

  void fetch("/api/ads/impression", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined);
}

type MembershipApiPayload = {
  membership?: {
    status?: string;
    accessLevel?: string;
  } | null;
};

const MEMBERSHIP_CACHE_TTL_MS = 5 * 60_000;

let cachedUserId: string | null = null;
let cachedIsPaid: boolean | null = null;
let cachedUntilMs = 0;
let inFlightUserId: string | null = null;
let inFlightPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

function subscribeMembership(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getCachedPaidStatus(userId: string | null): boolean | null {
  if (!userId) return false;
  if (cachedUserId === userId && cachedIsPaid !== null && Date.now() < cachedUntilMs) {
    return cachedIsPaid;
  }
  return null;
}

function isPaidMembershipPayload(data: MembershipApiPayload): boolean {
  const m = data.membership;
  if (!m) return false;
  return (
    m.status === "active" &&
    (m.accessLevel === "club" || m.accessLevel === "pro")
  );
}

function ensureMembershipLoaded(userId: string): void {
  if (getCachedPaidStatus(userId) !== null) return;
  if (inFlightPromise && inFlightUserId === userId) return;

  inFlightUserId = userId;
  inFlightPromise = fetch("/api/me/membership", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return false;
      const data = (await res.json().catch(() => ({}))) as MembershipApiPayload;
      return isPaidMembershipPayload(data);
    })
    .catch(() => false)
    .then((paid) => {
      cachedUserId = userId;
      cachedIsPaid = paid;
      cachedUntilMs = Date.now() + MEMBERSHIP_CACHE_TTL_MS;
      inFlightPromise = null;
      inFlightUserId = null;
      notifyListeners();
    });
}

/**
 * ISR-safe client hook: determines whether the signed-in user holds an active
 * paid BYTE Club/Pro membership via a single deduplicated client fetch to
 * `/api/me/membership`. Safe when rendered without `<SessionProvider>` (SSR tests).
 */
export function useAdFreePaidMember(): { isPaidMember: boolean; resolved: boolean } {
  const sessionCtx = useContext(SessionContext);
  const status = sessionCtx?.status ?? "unauthenticated";
  const userId =
    status === "authenticated"
      ? ((sessionCtx?.data?.user as { id?: string } | undefined)?.id ??
          sessionCtx?.data?.user?.email ??
          "authenticated")
      : null;

  const cached = useSyncExternalStore(
    subscribeMembership,
    () => (status === "authenticated" ? getCachedPaidStatus(userId) : false),
    () => null,
  );

  useEffect(() => {
    if (status === "authenticated" && userId) {
      ensureMembershipLoaded(userId);
    }
  }, [status, userId]);

  if (status === "loading") {
    return { isPaidMember: false, resolved: false };
  }
  if (status !== "authenticated") {
    return { isPaidMember: false, resolved: true };
  }
  if (cached === null) {
    return { isPaidMember: false, resolved: false };
  }
  return { isPaidMember: cached, resolved: true };
}
