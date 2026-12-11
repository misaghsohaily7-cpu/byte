import { z } from "zod";

export const playlistKinds = ["recipe", "article", "product", "mixed"] as const;
export const playlistSlots = ["home", "index", "vertical", "recipes", "log", "shop"] as const;

const isoDate = z.string().datetime({ offset: true }).nullable().optional();

const itemEditorialFields = {
  noteFa: z.string().trim().max(400).nullable().optional(),
  noteEn: z.string().trim().max(400).nullable().optional(),
  badgeFa: z.string().trim().max(40).nullable().optional(),
  badgeEn: z.string().trim().max(40).nullable().optional(),
};

const playlistItemSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("recipe"), contentId: z.string().min(1).max(80), ...itemEditorialFields }),
  z.object({ type: z.literal("article"), contentId: z.string().min(1).max(80), ...itemEditorialFields }),
  z.object({ type: z.literal("product"), contentId: z.string().min(1).max(80), ...itemEditorialFields }),
]);

const placementSchema = z.object({
  slot: z.enum(playlistSlots),
  verticalId: z.string().min(1).max(80).nullable().optional(),
  position: z.number().int().min(0).max(100_000).default(0),
  enabled: z.boolean().default(true),
  startsAt: isoDate,
  endsAt: isoDate,
}).superRefine((placement, ctx) => {
  if (placement.slot === "vertical" && !placement.verticalId) {
    ctx.addIssue({ code: "custom", path: ["verticalId"], message: "vertical_required" });
  }
  if (placement.slot !== "vertical" && placement.verticalId) {
    ctx.addIssue({ code: "custom", path: ["verticalId"], message: "vertical_not_allowed" });
  }
  if (placement.startsAt && placement.endsAt && Date.parse(placement.endsAt) <= Date.parse(placement.startsAt)) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "invalid_schedule" });
  }
});

const safeImageUrl = z.string().trim().max(1000).nullable().optional().refine((value) => {
  if (!value) return true;
  if (value.startsWith("/uploads/") || value.startsWith("/media/")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}, "image_must_be_site_path_or_https");

export const playlistWriteSchema = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
    titleFa: z.string().trim().min(2).max(160),
    titleEn: z.string().trim().min(2).max(160),
    descriptionFa: z.string().max(1200).nullable().optional(),
    descriptionEn: z.string().max(1200).nullable().optional(),
    kind: z.enum(playlistKinds).default("mixed"),
    layout: z.enum(["ordered", "grouped"]).default("ordered"),
    coverImage: safeImageUrl,
    coverAltFa: z.string().trim().max(300).nullable().optional(),
    coverAltEn: z.string().trim().max(300).nullable().optional(),
    metaTitleFa: z.string().trim().max(160).nullable().optional(),
    metaTitleEn: z.string().trim().max(160).nullable().optional(),
    metaDescriptionFa: z.string().trim().max(320).nullable().optional(),
    metaDescriptionEn: z.string().trim().max(320).nullable().optional(),
    socialImage: safeImageUrl,
    relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional().default([]),
    showPageAfterEnd: z.boolean().default(true),
    published: z.boolean(),
    placements: z.array(placementSchema).max(20).default([]),
    items: z.array(playlistItemSchema).max(100),
  })
  .superRefine((value, ctx) => {
    if (value.published && value.items.length === 0) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "published_playlist_requires_items" });
    }
    if (value.kind !== "mixed" && value.items.some((item) => item.type !== value.kind)) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "item_type_must_match_collection_kind" });
    }
    const seen = new Set<string>();
    value.items.forEach((item, index) => {
      const key = `${item.type}:${item.contentId}`;
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", path: ["items", index], message: "duplicate_playlist_item" });
      }
      seen.add(key);
    });
    const placementKeys = new Set<string>();
    value.placements.forEach((placement, index) => {
      const key = `${placement.slot}:${placement.verticalId ?? ""}`;
      if (placementKeys.has(key)) {
        ctx.addIssue({ code: "custom", path: ["placements", index], message: "duplicate_playlist_placement" });
      }
      placementKeys.add(key);
    });
  });

export type PlaylistWriteInput = z.infer<typeof playlistWriteSchema>;
export type PlaylistItemInput = PlaylistWriteInput["items"][number];
export type PlaylistPlacementInput = PlaylistWriteInput["placements"][number];

/** Allows a code-first rollout to precede the additive migration safely. */
export function isPlaylistSchemaMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; meta?: { table?: unknown; column?: unknown; modelName?: unknown } };
  const target = [candidate.meta?.table, candidate.meta?.column, candidate.meta?.modelName]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  return (candidate.code === "P2021" || candidate.code === "P2022") && /ContentPlaylist/i.test(target);
}

/** Keep only references that survived the normal public content projection. */
export function visiblePlaylistEntries<T extends { kind: "recipe" | "article" | "product"; slug: string }>(
  entries: T[],
  recipeSlugs: ReadonlySet<string>,
  articleSlugs: ReadonlySet<string>,
  productSlugs: ReadonlySet<string> = new Set(),
): T[] {
  return entries.filter((entry) =>
    entry.kind === "recipe" ? recipeSlugs.has(entry.slug)
      : entry.kind === "article" ? articleSlugs.has(entry.slug)
        : productSlugs.has(entry.slug),
  );
}

export function placementIsActive(
  placement: { enabled: boolean; startsAt?: string | null; endsAt?: string | null },
  now = Date.now(),
): boolean {
  return placement.enabled &&
    (!placement.startsAt || Date.parse(placement.startsAt) <= now) &&
    (!placement.endsAt || Date.parse(placement.endsAt) > now);
}

/** Keep an independently published landing page after its last enabled placement ends. */
export function playlistPageIsVisibleAfterSchedule(
  showPageAfterEnd: boolean,
  placements: readonly { enabled: boolean; endsAt?: Date | string | null }[],
  now = Date.now(),
): boolean {
  const enabled = placements.filter((placement) => placement.enabled);
  const allEnded = enabled.length > 0 && enabled.every((placement) => {
    if (!placement.endsAt) return false;
    const end = placement.endsAt instanceof Date ? placement.endsAt.getTime() : Date.parse(placement.endsAt);
    return Number.isFinite(end) && end <= now;
  });
  return showPageAfterEnd || !allEnded;
}
