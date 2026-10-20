import { db } from "@/lib/db";
import { isPlaylistSchemaMissing, type PlaylistItemInput, type PlaylistWriteInput } from "@/lib/playlists";

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;

export type PlaylistContentChoice = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  public: boolean;
};

export type AdminPlaylistItem = PlaylistContentChoice & {
  type: "recipe" | "article";
  position: number;
};

export type AdminPlaylist = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  published: boolean;
  updatedAt: string;
  items: AdminPlaylistItem[];
};

export type AdminPlaylistSetup = {
  playlists: AdminPlaylist[];
  recipes: PlaylistContentChoice[];
  articles: PlaylistContentChoice[];
};

export type PublicPlaylistSummary = {
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  recipeCount: number;
  articleCount: number;
  updatedAt: string;
};

function recipeIsPublic(recipe: {
  published: boolean;
  approvalStatus: string;
  partnerId: string | null;
  partner: { status: string } | null;
  variations: { id: string }[];
}) {
  return recipe.published &&
    recipe.approvalStatus === "approved" &&
    (!recipe.partnerId || recipe.partner?.status === "approved") &&
    recipe.variations.length > 0;
}

function mapAdminPlaylist(row: {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  published: boolean;
  updatedAt: Date;
  items: Array<{
    id: string;
    position: number;
    recipe: null | {
      id: string;
      slug: string;
      titleFa: string;
      titleEn: string;
      published: boolean;
      approvalStatus: string;
      partnerId: string | null;
      partner: { status: string } | null;
      variations: { id: string }[];
    };
    article: null | { id: string; slug: string; titleFa: string; titleEn: string; published: boolean };
  }>;
}): AdminPlaylist {
  const items: AdminPlaylistItem[] = [];
  for (const item of row.items) {
    if (item.recipe) {
      items.push({
        id: item.recipe.id,
        slug: item.recipe.slug,
        titleFa: item.recipe.titleFa,
        titleEn: item.recipe.titleEn,
        public: recipeIsPublic(item.recipe),
        type: "recipe",
        position: item.position,
      });
    } else if (item.article) {
      items.push({
        id: item.article.id,
        slug: item.article.slug,
        titleFa: item.article.titleFa,
        titleEn: item.article.titleEn,
        public: item.article.published,
        type: "article",
        position: item.position,
      });
    }
  }

  return {
    id: row.id,
    slug: row.slug,
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    descriptionFa: row.descriptionFa,
    descriptionEn: row.descriptionEn,
    published: row.published,
    updatedAt: row.updatedAt.toISOString(),
    items,
  };
}

export async function getAdminPlaylistSetup(): Promise<AdminPlaylistSetup> {
  const [playlistRows, recipeRows, articleRows] = await Promise.all([
    db.contentPlaylist.findMany({
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      include: {
        items: {
          orderBy: [{ position: "asc" }, { id: "asc" }],
          include: {
            recipe: {
              select: {
                id: true,
                slug: true,
                titleFa: true,
                titleEn: true,
                published: true,
                approvalStatus: true,
                partnerId: true,
                partner: { select: { status: true } },
                variations: { where: { published: true }, select: { id: true }, take: 1 },
              },
            },
            article: { select: { id: true, slug: true, titleFa: true, titleEn: true, published: true } },
          },
        },
      },
    }),
    db.recipe.findMany({
      orderBy: [{ titleEn: "asc" }, { id: "asc" }],
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        published: true,
        approvalStatus: true,
        partnerId: true,
        partner: { select: { status: true } },
        variations: { where: { published: true }, select: { id: true }, take: 1 },
      },
    }),
    db.article.findMany({
      orderBy: [{ titleEn: "asc" }, { id: "asc" }],
      select: { id: true, slug: true, titleFa: true, titleEn: true, published: true },
    }),
  ]);

  return {
    playlists: playlistRows.map(mapAdminPlaylist),
    recipes: recipeRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      titleFa: row.titleFa,
      titleEn: row.titleEn,
      public: recipeIsPublic(row),
    })),
    articles: articleRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      titleFa: row.titleFa,
      titleEn: row.titleEn,
      public: row.published,
    })),
  };
}

type PublicPlaylistRow = {
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  updatedAt: Date;
  items: Array<{
    recipe: null | {
      published: boolean;
      approvalStatus: string;
      partnerId: string | null;
      partner: { status: string } | null;
      variations: { id: string }[];
    };
    article: null | { published: boolean };
  }>;
};

function mapPublicPlaylist(row: PublicPlaylistRow): PublicPlaylistSummary | null {
  const visible = row.items.filter((item) =>
    item.recipe ? recipeIsPublic(item.recipe) : Boolean(item.article?.published),
  );
  if (visible.length === 0) return null;
  return {
    slug: row.slug,
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    descriptionFa: row.descriptionFa,
    descriptionEn: row.descriptionEn,
    recipeCount: visible.filter((item) => Boolean(item.recipe)).length,
    articleCount: visible.filter((item) => Boolean(item.article)).length,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function readPublicPlaylists(slug?: string): Promise<PublicPlaylistSummary[]> {
  try {
    const rows = await db.contentPlaylist.findMany({
      where: { published: true, ...(slug ? { slug } : {}) },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      include: {
        items: {
          orderBy: [{ position: "asc" }, { id: "asc" }],
          include: {
            recipe: {
              select: {
                published: true,
                approvalStatus: true,
                partnerId: true,
                partner: { select: { status: true } },
                variations: { where: { published: true }, select: { id: true }, take: 1 },
              },
            },
            article: { select: { published: true } },
          },
        },
      },
    });
    return rows.map((row) => mapPublicPlaylist(row)).filter((row): row is PublicPlaylistSummary => Boolean(row));
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return [];
    throw error;
  }
}

export async function listPublicPlaylists(): Promise<PublicPlaylistSummary[]> {
  return readPublicPlaylists();
}

export async function getPublicPlaylist(slug: string): Promise<PublicPlaylistSummary | null> {
  return (await readPublicPlaylists(slug))[0] ?? null;
}

async function assertItemsExist(items: PlaylistItemInput[]) {
  const recipeIds = items.filter((item) => item.type === "recipe").map((item) => item.contentId);
  const articleIds = items.filter((item) => item.type === "article").map((item) => item.contentId);
  const [recipes, articles] = await Promise.all([
    recipeIds.length ? db.recipe.count({ where: { id: { in: recipeIds } } }) : 0,
    articleIds.length ? db.article.count({ where: { id: { in: articleIds } } }) : 0,
  ]);
  if (recipes !== recipeIds.length || articles !== articleIds.length) throw new Error("content_missing");
}

async function assertItemsPublic(items: PlaylistItemInput[]) {
  const recipeIds = items.filter((item) => item.type === "recipe").map((item) => item.contentId);
  const articleIds = items.filter((item) => item.type === "article").map((item) => item.contentId);
  const [recipes, articles] = await Promise.all([
    recipeIds.length
      ? db.recipe.count({
          where: {
            id: { in: recipeIds },
            published: true,
            approvalStatus: "approved",
            OR: [{ partnerId: null }, { partner: { status: "approved" } }],
            variations: { some: { published: true } },
          },
        })
      : 0,
    articleIds.length ? db.article.count({ where: { id: { in: articleIds }, published: true } }) : 0,
  ]);
  if (recipes !== recipeIds.length || articles !== articleIds.length) throw new Error("unpublished_item");
}

function itemCreate(item: PlaylistItemInput, position: number) {
  return {
    position,
    ...(item.type === "recipe" ? { recipeId: item.contentId } : { articleId: item.contentId }),
  };
}

function playlistData(input: PlaylistWriteInput) {
  return {
    slug: input.slug,
    titleFa: input.titleFa,
    titleEn: input.titleEn,
    descriptionFa: input.descriptionFa?.trim() || null,
    descriptionEn: input.descriptionEn?.trim() || null,
    published: input.published,
  };
}

export async function createAdminPlaylist(input: PlaylistWriteInput): Promise<{ id: string }> {
  await assertItemsExist(input.items);
  if (input.published) await assertItemsPublic(input.items);
  const row = await db.contentPlaylist.create({
    data: {
      ...playlistData(input),
      items: { create: input.items.map(itemCreate) },
    },
    select: { id: true },
  });
  return row;
}

export async function updateAdminPlaylist(
  id: string,
  input: PlaylistWriteInput,
): Promise<void> {
  await assertItemsExist(input.items);
  if (input.published) await assertItemsPublic(input.items);
  await db.$transaction(async (tx) => {
    await tx.contentPlaylist.update({ where: { id }, data: playlistData(input) });
    await tx.contentPlaylistItem.deleteMany({ where: { playlistId: id } });
    await tx.contentPlaylistItem.createMany({
      data: input.items.map((item, position) => ({ playlistId: id, ...itemCreate(item, position) })),
    });
  }, TX_OPTS);
}

export async function deleteAdminPlaylist(id: string): Promise<void> {
  await db.contentPlaylist.delete({ where: { id } });
}
