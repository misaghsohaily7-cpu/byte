import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getRecipes, getVerticals, type RecipeFamily } from "@/data";
import { findUserByInstagramHandle } from "@/lib/repositories/users";
import { getPublishedRecipesByAuthor } from "@/lib/repositories/recipes";
import { getRecipeNutritionIndex } from "@/lib/repositories/nutrition";
import { getReferralTier } from "@/lib/repositories/referrals";
import { buildItemListJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { dataVertical } from "@/lib/vertical-colors";
import { ViewTracker } from "@/components/analytics/view-tracker";
import {
  buildCreatorMetadata,
  buildCreatorPersonJsonLd,
  CREATOR_SITE_URL,
} from "@/lib/creator-seo";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";
import { CreatorScreen } from "./creator-screen";

/**
 * /creators/[handle] (I3) — PUBLIC CREATOR PROFILE. Server component: one
 * creator lookup, one author-scoped recipe query (published + approved), the
 * public snapshot for canonical RecipeFamily cards, and the SSR calorie
 * index. ISR 60 like the rest of the public surface.
 */
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const creator = await findUserByInstagramHandle(handle);
  if (!creator) return { title: "Creator not found | BYTE" };
  return buildCreatorMetadata(creator);
}

export default async function CreatorPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const creator = await findUserByInstagramHandle(handle);
  if (!creator) notFound();

  const [rows, allRecipes, verticals] = await Promise.all([
    getPublishedRecipesByAuthor(creator.id),
    getRecipes(),
    getVerticals(),
  ]);

  /* the ordered author rows → canonical public RecipeFamily objects */
  const bySlug = new Map(allRecipes.map((r) => [r.slug, r]));
  const recipes: RecipeFamily[] = rows
    .map((r) => bySlug.get(r.slug))
    .filter((r): r is RecipeFamily => !!r);

  /* UI5 — keep only this creator's calorie summaries in the client payload */
  const fullIndex = await getRecipeNutritionIndex();
  const nutritionIndex: Record<string, RecipeFamilyCalorieSummary> = {};
  for (const r of recipes) {
    if (fullIndex[r.slug]) nutritionIndex[r.slug] = fullIndex[r.slug];
  }

  const specialty = verticals.find((v) => v.id === creator.specialty);
  const themeToken = specialty?.color ?? "mustard";

  /* I7 — referral tier badge (Level from the creator's successful invites) */
  const tier = await getReferralTier(creator.id);

  /* ── JSON-LD ── */
  const displayName = creator.name ?? `@${creator.instagramHandle}`;
  const personLd = buildCreatorPersonJsonLd({
    name: creator.name,
    instagramHandle: creator.instagramHandle,
    bioFa: creator.bioFa,
    bioEn: creator.bioEn,
    avatar: creator.avatar,
    specialtyName: specialty?.name_en ?? null,
  });
  const itemListLd = buildItemListJsonLd(
    recipes.map((r) => ({
      name: r.title_fa,
      url: `/recipes/${r.slug}`,
      image: r.image,
    })),
    CREATOR_SITE_URL,
    { name: `BYTE — Recipes by ${displayName}` },
  );

  return (
    <div {...dataVertical(themeToken)} className="flex flex-1 flex-col">
      {/* I4 — record the profile view (fire-and-forget, public only) */}
      <ViewTracker entityType="creator" entityId={creator.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(personLd) }}
      />
      {itemListLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListLd) }}
        />
      )}

      <CreatorScreen
        creator={{
          id: creator.id,
          name: creator.name,
          username: creator.username,
          instagramHandle: creator.instagramHandle,
          instagramFollowers: creator.instagramFollowers,
          bioFa: creator.bioFa,
          bioEn: creator.bioEn,
          avatar: creator.avatar,
          specialty: creator.specialty,
          isVerified: creator.isVerified,
          activityTier: creator.activityTier,
        }}
        recipes={recipes}
        nutritionIndex={nutritionIndex}
        tier={tier}
      />
    </div>
  );
}
