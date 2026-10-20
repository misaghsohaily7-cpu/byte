import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getRecipeBySlug, getVerticals, lockRecipeFamilyForFree } from "@/data";
import { isGatingEnabled } from "@/lib/settings";
import { resolveViewer } from "@/lib/membership";
import { dataVertical } from "@/lib/vertical-colors";
import { CookScreen } from "./cook-screen";

/**
 * /recipes/[slug]/cook (CM1) — fullscreen Cook Mode. Published+approved only
 * (the public data layer already filters; an unknown/unpublished slug → 404).
 * The wrapper carries the recipe's OWN vertical token (D5) so Cook Mode is
 * themed per world. Optional `?variation=` selects a variant (defaults to the
 * first published one).
 */
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const recipe = await getRecipeBySlug(slug);
  if (!recipe) return { title: "Cook Mode | BYTE" };
  return {
    title: `${recipe.title_fa} — ${"COOK.MODE"} | BYTE`,
    robots: { index: false, follow: true },
    alternates: { canonical: `/recipes/${recipe.slug}` },
  };
}

export default async function CookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variation?: string | string[] }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;

  let recipe = await getRecipeBySlug(slug);
  if (recipe && (await isGatingEnabled())) {
    const viewer = await resolveViewer();
    if (!viewer.unlocked) recipe = lockRecipeFamilyForFree(recipe);
  }
  if (!recipe || recipe.variations.length === 0) notFound();

  const vp = Array.isArray(sp.variation) ? sp.variation[0] : sp.variation;
  const variation = (vp && recipe.variations.find((v) => v.slug === vp)) || recipe.variations[0];

  const verticals = await getVerticals();
  const token = verticals.find((v) => v.id === recipe.vertical)?.color ?? "mustard";

  return (
    <div {...dataVertical(token)} className="flex flex-1 flex-col">
      <CookScreen recipe={recipe} variation={variation} />
    </div>
  );
}
