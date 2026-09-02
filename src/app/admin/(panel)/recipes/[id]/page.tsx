import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAdminRecipe } from "@/lib/repositories/recipes";
import { RecipeEditor } from "./editor/recipe-editor";

/**
 * /admin/recipes/[id] — 4-tab editor (R4b-1).
 * Server render = layout gate (1) + recipe full load (1) = 2 queries.
 * Registries (verticals/tags/ingredients/related light lists) are fetched
 * client-side ONCE from /api/admin/registries (API scope, not render scope).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Recipe editor",
  robots: { index: false, follow: false },
};

export default async function RecipeEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const recipe = await getAdminRecipe(id);
  if (!recipe) notFound();
  return <RecipeEditor initialRecipe={recipe} />;
}
