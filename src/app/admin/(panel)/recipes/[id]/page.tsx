import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getAdminRecipeByRef } from "@/lib/repositories/recipes";
import { getPanelViewer } from "@/lib/panel-viewer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Recipe",
  robots: { index: false, follow: false },
};

/**
 * U — legacy /admin/recipes/[id] is now a 307 redirect to the UNIFIED
 * editor (/admin/recipes/{slug}/edit). Accepts BOTH the recipe cuid and
 * the slug; the cuid form lands on ?tab=base (the variation editor was
 * the old R4b destination), the slug form lands on the default family tab.
 * Unknown ref → the existing 404 boundary.
 */
export default async function RecipeRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: ref } = await params;
  const [recipe, viewer] = await Promise.all([getAdminRecipeByRef(ref), getPanelViewer()]);
  if (!recipe) notFound();
  if ((viewer?.recipeOnly ?? true) && recipe.authorId !== viewer?.userId) notFound();
  redirect(
    recipe.id === ref
      ? `/admin/recipes/${recipe.slug}/edit?tab=base`
      : `/admin/recipes/${recipe.slug}/edit`,
  );
}
