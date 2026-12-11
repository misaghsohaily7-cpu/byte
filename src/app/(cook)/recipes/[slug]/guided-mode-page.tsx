import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ContentProvider } from "@/data/client";
import { getSiteRecipeBundle } from "@/lib/site-content";
import { dataVertical } from "@/lib/vertical-colors";
import {
  availableGuidedModes,
  guidedModeHref,
  guidedModeLabel,
  isGuidedContentLocked,
  resolveRecipeGuidedMode,
  type GuidedMode,
  shouldRedirectLegacyCook,
} from "@/lib/cook/guided-mode";
import { GuidedModeScreen } from "./cook/cook-screen";

export async function buildGuidedModeMetadata(
  slug: string,
  requestedMode: GuidedMode,
): Promise<Metadata> {
  const bundle = await getSiteRecipeBundle(slug);
  const recipe = bundle?.recipe;
  const modeLabel = guidedModeLabel(requestedMode, false);
  if (!recipe) {
    return {
      title: modeLabel,
      robots: { index: false, follow: true },
    };
  }
  return {
    title: `${recipe.title_fa} — ${guidedModeLabel(requestedMode, true)}`,
    robots: { index: false, follow: true },
    alternates: { canonical: `/recipes/${recipe.slug}` },
  };
}

export async function GuidedModePage({
  slug,
  searchParams,
  requestedMode,
}: {
  slug: string;
  searchParams: { variation?: string | string[]; mode?: string | string[] };
  requestedMode: GuidedMode;
}) {
  const bundle = await getSiteRecipeBundle(slug);
  if (!bundle || bundle.recipe.variations.length === 0) notFound();
  const { recipe, ingredients, vertical } = bundle;

  const selectedVariation = Array.isArray(searchParams.variation) ? searchParams.variation[0] : searchParams.variation;
  const variation = (selectedVariation && recipe.variations.find((item) => item.slug === selectedVariation)) || recipe.variations[0];
  if (isGuidedContentLocked(recipe, variation)) {
    redirect(`/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(variation.slug)}`);
  }
  const defaultMode = resolveRecipeGuidedMode(recipe, variation);

  // A URL written before BYTE introduced four modes used `/cook` for every
  // vertical. Keep those links useful by routing them to the correct guide.
  const explicitMode = Array.isArray(searchParams.mode) ? searchParams.mode[0] : searchParams.mode;
  if (requestedMode === "cook" && defaultMode !== "cook" && shouldRedirectLegacyCook(recipe.vertical, explicitMode)) {
    redirect(guidedModeHref(recipe.slug, variation.slug, defaultMode));
  }

  const availableModes = availableGuidedModes(recipe, variation);
  if (!availableModes.includes(requestedMode)) {
    redirect(guidedModeHref(recipe.slug, variation.slug, defaultMode));
  }

  const ingredientIds = new Set(variation.formula.items.map((item) => item.ingredient));
  const content = {
    verticals: vertical ? [vertical] : [],
    ingredients: ingredients.filter((item) => ingredientIds.has(item.id)),
    tags: [],
    recipes: [],
    articles: [],
    products: [],
    playlists: [],
  };
  const token = vertical?.color ?? "mustard";

  return (
    <ContentProvider content={content}><div {...dataVertical(token)} className="flex flex-1 flex-col">
      <GuidedModeScreen recipe={recipe} variation={variation} guidedMode={requestedMode} availableModes={availableModes} />
    </div></ContentProvider>
  );
}
