/**
 * Query scopes for non-admin recipe-author pickers. They may see public,
 * approved related content and their own recipe drafts, never other drafts.
 */
export function registryPickerScope(authorId?: string) {
  if (!authorId) return { recipes: undefined, articles: undefined, products: undefined };
  return {
    recipes: {
      OR: [
        {
          published: true,
          approvalStatus: "approved",
          OR: [{ statusFa: "published" }, { statusEn: "published" }],
        },
        { authorId },
      ],
    },
    articles: {
      published: true,
      OR: [{ statusFa: "published" }, { statusEn: "published" }],
    },
    products: {
      published: true,
      approvalStatus: "approved",
      OR: [{ statusFa: "published" }, { statusEn: "published" }],
    },
  };
}
