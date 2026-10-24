import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getPanelViewer } from "@/lib/panel-viewer";
import { listCreatorRecipes } from "@/lib/repositories/recipes";
import { CreatorRecipesClient } from "./creator-recipes-client";
import { AdminForbidden } from "@/components/retro/admin-forbidden";

/**
 * /admin/creator/recipes (I2) — the influencer's OWN recipe list. Author-
 * scoped at the QUERY level: only rows with authorId = the viewer are ever
 * loaded (one query; sorted updatedAt DESC).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My recipes — BYTE",
  robots: { index: false, follow: false },
};

export default async function CreatorRecipesPage() {
  const viewer = await getPanelViewer();
  if (!viewer) redirect("/admin/login");
  if (!viewer.creatorEnabled) return <AdminForbidden page="/admin/creator/recipes" role={viewer.role} />;
  const recipes = await listCreatorRecipes(viewer.userId);
  return <CreatorRecipesClient initial={recipes} />;
}
