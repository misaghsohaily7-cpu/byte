import type { Metadata } from "next";
import { listVerticals } from "@/lib/repositories/taxonomy";
import { NewRecipeForm } from "./new-recipe-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — New recipe",
  robots: { index: false, follow: false },
};

/**
 * I2 — verticals are loaded SERVER-side and passed in, so this page works
 * for influencers too (the /api/admin/registries feed stays panel-only, and
 * the full registry is never exposed to a creator).
 */
export default async function NewRecipePage() {
  const verticals = await listVerticals();
  return <NewRecipeForm verticals={verticals} />;
}
