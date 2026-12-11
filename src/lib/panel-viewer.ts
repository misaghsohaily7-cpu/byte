import { cache } from "react";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getLiveUser } from "@/lib/repositories/users";

/**
 * panel-viewer.ts (I2) — resolve the CURRENT panel viewer's id + LIVE role
 * for server components (the (panel) layout already gates access; page-level
 * guards need the role to enforce owner scoping).
 */
export type PanelViewer = { userId: string; role: string; creatorEnabled: boolean; creatorOnly: boolean; recipeOnly: boolean };

async function getPanelViewerUncached(): Promise<PanelViewer | null> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return null;
  const live = await getLiveUser(userId);
  if (!live) return null;
  const creatorEnabled = live.creatorEnabled || live.role === "influencer";
  const creatorOnly = creatorEnabled && !["admin", "editor", "staff"].includes(live.role);
  const recipeOnly = live.role !== "admin";
  return { userId, role: live.role, creatorEnabled, creatorOnly, recipeOnly };
}

export const getPanelViewer = cache(getPanelViewerUncached);
