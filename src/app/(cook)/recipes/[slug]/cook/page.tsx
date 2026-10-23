import type { Metadata } from "next";
import { getRecipeBySlug } from "@/data";
import { GuidedModePage } from "../guided-mode-page";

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
    title: `${recipe.title_fa} — BYTE GUIDE.MODE`,
    robots: { index: false, follow: true },
    alternates: { canonical: `/recipes/${recipe.slug}` },
  };
}

export default async function CookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variation?: string | string[]; mode?: string | string[] }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  return GuidedModePage({ slug, searchParams: sp, requestedMode: "cook" });
}
