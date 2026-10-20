import { z } from "zod";

const playlistItemSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("recipe"), contentId: z.string().min(1).max(80) }),
  z.object({ type: z.literal("article"), contentId: z.string().min(1).max(80) }),
]);

export const playlistWriteSchema = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
    titleFa: z.string().trim().min(2).max(160),
    titleEn: z.string().trim().min(2).max(160),
    descriptionFa: z.string().max(1200).nullable().optional(),
    descriptionEn: z.string().max(1200).nullable().optional(),
    published: z.boolean(),
    items: z.array(playlistItemSchema).max(100),
  })
  .superRefine((value, ctx) => {
    if (value.published && value.items.length === 0) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "published_playlist_requires_items" });
    }
    const seen = new Set<string>();
    value.items.forEach((item, index) => {
      const key = `${item.type}:${item.contentId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index],
          message: "duplicate_playlist_item",
        });
      }
      seen.add(key);
    });
  });

export type PlaylistWriteInput = z.infer<typeof playlistWriteSchema>;
export type PlaylistItemInput = PlaylistWriteInput["items"][number];

/** Allows a code-first rollout to precede the additive migration safely. */
export function isPlaylistSchemaMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; meta?: { table?: unknown } };
  const table = typeof candidate.meta?.table === "string" ? candidate.meta.table : "";
  return candidate.code === "P2021" && /ContentPlaylist/i.test(table);
}

/** Keep only references that survived the regular public content projection. */
export function visiblePlaylistEntries<T extends { kind: "recipe" | "article"; slug: string }>(
  entries: T[],
  recipeSlugs: ReadonlySet<string>,
  articleSlugs: ReadonlySet<string>,
): T[] {
  return entries.filter((entry) =>
    entry.kind === "recipe" ? recipeSlugs.has(entry.slug) : articleSlugs.has(entry.slug),
  );
}
