import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getAdminVariationForEdit } from "@/lib/repositories/recipes";
import { getRegistries } from "@/lib/repositories/recipes";
import { listAuthors } from "@/lib/repositories/users";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import { VariationEditClient } from "./edit-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit variation",
  robots: { index: false, follow: false },
};

/**
 * /admin/recipes/[id]/[variation]/edit (B3) — SIMPLE variation editor.
 * Dynamic segment names are forced by the pre-existing R4b routes; the
 * VALUES are the recipe slug + variation slug. Unknown pair → redirect to
 * the recipe's family editor. The formula editor needs the ingredient
 * registry (baker's % rows reference Ingredient ids).
 */
export default async function VariationEditPage({
  params,
}: {
  params: Promise<{ id: string; variation: string }>;
}) {
  const { id: recipeSlug, variation: variationSlug } = await params;
  const guard = await requireRecipeAuthor(recipeSlug);
  if (!guard.ok) notFound();
  const found = await getAdminVariationForEdit(recipeSlug, variationSlug);
  if (!found) redirect(`/admin/recipes/${encodeURIComponent(recipeSlug)}/edit`);

  const [registries, authors] = await Promise.all([
    getRegistries(guard.creatorOnly ? { authorId: guard.userId } : undefined),
    guard.creatorOnly ? Promise.resolve([]) : listAuthors(),
  ]);

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">
          Edit variation
        </h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          recipe: {found.recipe.slug} · variation: {found.variation.slug} ·
          save revalidates the public site
        </p>
      </div>
      <VariationEditClient
        recipeSlug={found.recipe.slug}
        verticalId={found.recipe.verticalId}
        variation={found.variation}
        ingredients={registries.ingredients}
        relatedRegistries={{ articlesLight: registries.articlesLight, productsLight: registries.productsLight }}
        authors={authors}
        canAssignAuthor={!guard.creatorOnly}
        defaultAuthorId={guard.creatorOnly ? guard.userId : undefined}
      />
    </div>
  );
}
