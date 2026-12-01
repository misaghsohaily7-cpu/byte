import type { Metadata } from "next";
import { buildGuidedModeMetadata, GuidedModePage } from "../guided-mode-page";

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
  return buildGuidedModeMetadata(slug, "cook");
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
