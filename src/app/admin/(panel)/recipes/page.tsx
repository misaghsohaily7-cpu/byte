import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listAdminRecipes } from "@/lib/repositories/recipes";
import { getPanelViewer } from "@/lib/panel-viewer";
import { isInfluencerRole } from "@/lib/repositories/users";
import { RecipesClient } from "./recipes-client";

/**
 * /admin/recipes — LIST (R4b-1). Server shell: 2 queries (page + count);
 * the client takes over for search/filter/pagination via the API.
 * I2 — influencers are redirected to their own scoped list.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Recipes",
  robots: { index: false, follow: false },
};

export default async function AdminRecipesPage() {
  const viewer = await getPanelViewer();
  if (isInfluencerRole(viewer?.role)) redirect("/admin/creator/recipes");
  const initial = await listAdminRecipes({ page: 1, pageSize: 10 });
  return <RecipesClient initial={initial} />;
}
