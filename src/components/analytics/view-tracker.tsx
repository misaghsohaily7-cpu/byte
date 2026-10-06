"use client";

/**
 * view-tracker.tsx (I4) — mount this on a PUBLIC page to record a view.
 * Renders nothing. Server pages embed it with the resolved entity id.
 */
import { useAnalytics } from "@/hooks/use-analytics";
import type { ClientEntityType } from "@/lib/analytics/client";

export function ViewTracker({
  entityType,
  entityId,
}: {
  entityType: ClientEntityType;
  entityId: string;
}) {
  useAnalytics(entityType, entityId);
  return null;
}
