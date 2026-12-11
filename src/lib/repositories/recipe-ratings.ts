import { z } from "zod";
import { db } from "@/lib/db";
import { isSafeMediaUrl } from "@/lib/repositories/cook-log";

const MAX_REVIEW_NOTE_LENGTH = 500;
const MAX_PHOTO_URL_LENGTH = 500;

const optionalReviewNoteSchema = z
  .union([z.string(), z.null()])
  .optional()
  .refine(
    (val) => {
      if (val === undefined || val === null) return true;
      return val.trim().length <= MAX_REVIEW_NOTE_LENGTH;
    },
    { message: "review_note_too_long" },
  )
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed || null;
  });

const optionalPhotoUrlSchema = z
  .union([z.string(), z.null()])
  .optional()
  .refine(
    (val) => {
      if (val === undefined || val === null) return true;
      const trimmed = val.trim();
      if (!trimmed) return true;
      return trimmed.length <= MAX_PHOTO_URL_LENGTH && isSafeMediaUrl(trimmed);
    },
    { message: "unsafe_media_url" },
  )
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed || null;
  });

export const recipeRatingInputSchema = z.object({
  recipeSlug: z.string().trim().min(1).max(120),
  variationSlug: z.string().trim().min(1).max(120),
  stars: z.number().int().min(1).max(5),
  reviewNote: optionalReviewNoteSchema,
  photoUrl: optionalPhotoUrlSchema,
});

export type RecipeRatingInput = z.input<typeof recipeRatingInputSchema>;

export type UserRecipeRating = {
  stars: number;
  reviewNote: string | null;
  photoUrl: string | null;
};

export type RecipeRatingSummary = {
  average: number;
  count: number;
  userRating: UserRecipeRating | null;
};

export type UpsertRecipeRatingResult = {
  rating: {
    id: string;
    recipeSlug: string;
    variationSlug: string;
    stars: number;
    reviewNote: string | null;
    photoUrl: string | null;
    updatedAt: string;
  };
  average: number;
  count: number;
};

export async function recipeExistsForRating(recipeSlug: string): Promise<boolean> {
  const clean = recipeSlug.trim();
  if (!clean) return false;
  const row = await db.recipe.findFirst({
    where: {
      slug: clean,
      published: true,
    },
    select: { id: true },
  });
  return row !== null;
}

/**
 * Aggregate 1–5★ rating summary for a recipe family (when `variationSlug` is
 * omitted) or a specific variation. When `viewerUserId` is supplied, also
 * returns the viewer's own rating.
 */
export async function getRecipeRatingSummary(
  recipeSlug: string,
  variationSlug?: string,
  viewerUserId?: string | null,
): Promise<RecipeRatingSummary> {
  const cleanSlug = recipeSlug.trim();
  const cleanVariation = variationSlug?.trim() || undefined;
  if (!cleanSlug) {
    return { average: 0, count: 0, userRating: null };
  }

  const where = cleanVariation
    ? { recipeSlug: cleanSlug, variationSlug: cleanVariation }
    : { recipeSlug: cleanSlug };

  const [agg, viewerRow] = await Promise.all([
    db.recipeRating.aggregate({
      where,
      _avg: { stars: true },
      _count: { _all: true },
    }),
    viewerUserId
      ? cleanVariation
        ? db.recipeRating.findUnique({
            where: {
              userId_recipeSlug_variationSlug: {
                userId: viewerUserId,
                recipeSlug: cleanSlug,
                variationSlug: cleanVariation,
              },
            },
            select: { stars: true, reviewNote: true, photoUrl: true },
          })
        : db.recipeRating.findFirst({
            where: { userId: viewerUserId, recipeSlug: cleanSlug },
            orderBy: { updatedAt: "desc" },
            select: { stars: true, reviewNote: true, photoUrl: true },
          })
      : Promise.resolve(null),
  ]);

  const count = agg._count._all ?? 0;
  const avgRaw = agg._avg.stars;
  const average = count > 0 && typeof avgRaw === "number" && Number.isFinite(avgRaw)
    ? Number(avgRaw.toFixed(2))
    : 0;

  return {
    average,
    count,
    userRating: viewerRow
      ? {
          stars: viewerRow.stars,
          reviewNote: viewerRow.reviewNote,
          photoUrl: viewerRow.photoUrl,
        }
      : null,
  };
}

/**
 * Upsert a signed-in user's 1–5★ rating for `(recipeSlug, variationSlug)` and
 * return the persisted rating alongside the fresh aggregate average & count.
 */
export async function upsertRecipeRating(
  userId: string,
  input: RecipeRatingInput,
): Promise<UpsertRecipeRatingResult> {
  const data = recipeRatingInputSchema.parse(input);

  const saved = await db.recipeRating.upsert({
    where: {
      userId_recipeSlug_variationSlug: {
        userId,
        recipeSlug: data.recipeSlug,
        variationSlug: data.variationSlug,
      },
    },
    create: {
      userId,
      recipeSlug: data.recipeSlug,
      variationSlug: data.variationSlug,
      stars: data.stars,
      reviewNote: data.reviewNote ?? null,
      photoUrl: data.photoUrl ?? null,
    },
    update: {
      stars: data.stars,
      ...(data.reviewNote !== undefined ? { reviewNote: data.reviewNote } : {}),
      ...(data.photoUrl !== undefined ? { photoUrl: data.photoUrl } : {}),
    },
  });

  const summary = await getRecipeRatingSummary(data.recipeSlug, data.variationSlug);

  return {
    rating: {
      id: saved.id,
      recipeSlug: saved.recipeSlug,
      variationSlug: saved.variationSlug,
      stars: saved.stars,
      reviewNote: saved.reviewNote,
      photoUrl: saved.photoUrl,
      updatedAt: saved.updatedAt.toISOString(),
    },
    average: summary.average,
    count: summary.count,
  };
}
