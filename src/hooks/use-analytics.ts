"use client";

/**
 * use-analytics.ts (I4) — fires ONE view beacon on mount (deduped per
 * session by sendViewBeacon). Public pages only; it never blocks render and
 * silently ignores errors.
 */
import { useEffect } from "react";

import { sendViewBeacon, type ClientEntityType } from "@/lib/analytics/client";

export function useAnalytics(entityType: ClientEntityType, entityId: string): void {
  useEffect(() => {
    if (!entityId) return;
    const referrer = typeof document !== "undefined" ? document.referrer : null;
    void sendViewBeacon({ entityType, entityId, referrer });
  }, [entityType, entityId]);
}
