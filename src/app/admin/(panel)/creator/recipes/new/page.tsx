import type { Metadata } from "next";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getRegistries } from "@/lib/repositories/recipes";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { WizardClient } from "./wizard-client";

/**
 * /admin/creator/recipes/new (I5) — the simplified, mobile-first recipe
 * wizard. INFLUENCER-only (others get the retro 403). One registries read
 * feeds the category select + the ingredient search.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add a recipe — BYTE",
  robots: { index: false, follow: false },
};

export default async function CreatorNewRecipePage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!viewer.creatorEnabled) {
    return <AdminForbidden page="/admin/creator/recipes/new" role={viewer.role} />;
  }

  const registries = await getRegistries({ authorId: viewer.userId });
  const ingredients = registries.ingredients.map((i) => ({
    id: i.id,
    nameFa: i.nameFa,
    nameEn: i.nameEn,
    verticals: i.verticalIds,
  }));

  return <WizardClient verticals={registries.verticals} ingredients={ingredients} />;
}
