import { cache } from "react";
import { db } from "@/lib/db";
import { bumpMemoryCacheVersion, withMemoryCache } from "@/lib/memory-cache";
import { Prisma } from "@prisma/client";
import { sanitizeRelatedToolIds } from "@/lib/tools/calculator-registry";
import {
  isPlaylistSchemaMissing,
  playlistWriteSchema,
  playlistPageIsVisibleAfterSchedule,
  type PlaylistItemInput,
  type PlaylistPlacementInput,
  type PlaylistWriteInput,
} from "@/lib/playlists";

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;
const PUBLIC_RECIPE_WHERE = {
  published: true,
  approvalStatus: "approved",
  OR: [{ partnerId: null }, { partner: { status: "approved" } }],
  variations: { some: { published: true } },
};
const PUBLIC_PRODUCT_WHERE = {
  published: true,
  approvalStatus: "approved",
  OR: [{ partnerId: null }, { partner: { status: "approved" } }],
};

export type PlaylistContentChoice = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  type: "recipe" | "article" | "product";
  public: boolean;
  inStock?: boolean;
  missing?: boolean;
};

export type AdminPlaylistItem = PlaylistContentChoice & {
  position: number;
  noteFa?: string | null;
  noteEn?: string | null;
  badgeFa?: string | null;
  badgeEn?: string | null;
};
export type PlaylistSlot = "home" | "index" | "vertical" | "recipes" | "log" | "shop";
export type AdminPlaylistPlacement = {
  slot: PlaylistSlot;
  verticalId: string | null;
  position: number;
  enabled: boolean;
  startsAt: string | null;
  endsAt: string | null;
};

export type AdminPlaylist = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  kind: "recipe" | "article" | "product" | "mixed";
  layout: "ordered" | "grouped";
  coverImage: string | null;
  coverAltFa: string | null;
  coverAltEn: string | null;
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  socialImage: string | null;
  relatedToolIds: string[];
  showPageAfterEnd: boolean;
  published: boolean;
  ownerId: string | null;
  pendingReview: boolean;
  updatedAt: string;
  items: AdminPlaylistItem[];
  pendingDraft: PlaylistWriteInput | null;
  pendingItems: AdminPlaylistItem[];
  placements: AdminPlaylistPlacement[];
};

export type AdminPlaylistListItem = Pick<
  AdminPlaylist,
  "id" | "slug" | "titleFa" | "titleEn" | "published" | "ownerId" | "pendingReview" | "updatedAt"
> & { itemCount: number };

export type AdminPlaylistSetup = {
  playlists: AdminPlaylistListItem[];
  verticals: Array<{ id: string; nameFa: string; nameEn: string }>;
  page: number;
  pageSize: number;
  total: number;
  pages: number;
};

export type PublicPlaylistSummary = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string | null;
  descriptionEn: string | null;
  kind: "recipe" | "article" | "product" | "mixed";
  layout: "ordered" | "grouped";
  coverImage: string | null;
  coverAltFa: string | null;
  coverAltEn: string | null;
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  socialImage: string | null;
  relatedToolIds: string[];
  recipeCount: number;
  articleCount: number;
  productCount: number;
  updatedAt: string;
  placements: AdminPlaylistPlacement[];
};

export type PublicPlaylistDetail = PublicPlaylistSummary & {
  items: Array<{
    id: string;
    position: number;
    kind: "recipe" | "article" | "product";
    slug: string;
    noteFa: string | null;
    noteEn: string | null;
    badgeFa: string | null;
    badgeEn: string | null;
  }>;
};

export type AdminPlaylistSearchResult = {
  items: PlaylistContentChoice[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
};

function recipeIsPublic(recipe: {
  published: boolean;
  approvalStatus: string;
  partnerId: string | null;
  partner: { status: string } | null;
  variations: { id: string }[];
}) {
  return recipe.published && recipe.approvalStatus === "approved" &&
    (!recipe.partnerId || recipe.partner?.status === "approved") && recipe.variations.length > 0;
}

function productIsPublic(product: {
  published: boolean;
  approvalStatus: string;
  partnerId: string | null;
  partner: { status: string } | null;
}) {
  return product.published && product.approvalStatus === "approved" &&
    (!product.partnerId || product.partner?.status === "approved");
}

function readRelatedToolIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return sanitizeRelatedToolIds(value.filter((item): item is string => typeof item === "string"));
}

function safePlaylistInput(value: unknown): PlaylistWriteInput | null {
  const parsed = playlistWriteSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function itemCreate(item: PlaylistItemInput, position: number) {
  return {
    position,
    contentType: item.type,
    contentId: item.contentId,
    noteFa: item.noteFa?.trim() || null,
    noteEn: item.noteEn?.trim() || null,
    badgeFa: item.badgeFa?.trim() || null,
    badgeEn: item.badgeEn?.trim() || null,
    ...(item.type === "recipe" ? { recipeId: item.contentId }
      : item.type === "article" ? { articleId: item.contentId }
        : { productId: item.contentId }),
  };
}

function placementCreate(placement: PlaylistPlacementInput) {
  const verticalId = placement.slot === "vertical" ? placement.verticalId ?? null : null;
  return {
    slot: placement.slot,
    placementKey: placement.slot === "vertical" ? `vertical:${verticalId}` : placement.slot,
    verticalId,
    position: placement.position,
    enabled: placement.enabled,
    startsAt: placement.startsAt ? new Date(placement.startsAt) : null,
    endsAt: placement.endsAt ? new Date(placement.endsAt) : null,
  };
}

function playlistData(input: PlaylistWriteInput) {
  return {
    slug: input.slug,
    titleFa: input.titleFa,
    titleEn: input.titleEn,
    descriptionFa: input.descriptionFa?.trim() || null,
    descriptionEn: input.descriptionEn?.trim() || null,
    kind: input.kind,
    layout: input.layout,
    coverImage: input.coverImage?.trim() || null,
    coverAltFa: input.coverAltFa?.trim() || null,
    coverAltEn: input.coverAltEn?.trim() || null,
    metaTitleFa: input.metaTitleFa?.trim() || null,
    metaTitleEn: input.metaTitleEn?.trim() || null,
    metaDescriptionFa: input.metaDescriptionFa?.trim() || null,
    metaDescriptionEn: input.metaDescriptionEn?.trim() || null,
    socialImage: input.socialImage?.trim() || null,
    relatedToolIds: sanitizeRelatedToolIds(input.relatedToolIds),
    showPageAfterEnd: input.showPageAfterEnd,
    published: input.published,
  };
}

async function assertItemsExist(items: PlaylistItemInput[]) {
  const recipeIds = items.filter((item) => item.type === "recipe").map((item) => item.contentId);
  const articleIds = items.filter((item) => item.type === "article").map((item) => item.contentId);
  const productIds = items.filter((item) => item.type === "product").map((item) => item.contentId);
  const [recipes, articles, products] = await Promise.all([
    recipeIds.length ? db.recipe.count({ where: { id: { in: recipeIds } } }) : 0,
    articleIds.length ? db.article.count({ where: { id: { in: articleIds } } }) : 0,
    productIds.length ? db.product.count({ where: { id: { in: productIds } } }) : 0,
  ]);
  if (recipes !== recipeIds.length || articles !== articleIds.length || products !== productIds.length) {
    throw new Error("content_missing");
  }
}

async function assertItemsPublic(items: PlaylistItemInput[]) {
  const recipeIds = items.filter((item) => item.type === "recipe").map((item) => item.contentId);
  const articleIds = items.filter((item) => item.type === "article").map((item) => item.contentId);
  const productIds = items.filter((item) => item.type === "product").map((item) => item.contentId);
  const [recipes, articles, products] = await Promise.all([
    recipeIds.length ? db.recipe.count({ where: { id: { in: recipeIds }, ...PUBLIC_RECIPE_WHERE } }) : 0,
    articleIds.length ? db.article.count({ where: { id: { in: articleIds }, published: true } }) : 0,
    productIds.length ? db.product.count({ where: { id: { in: productIds }, ...PUBLIC_PRODUCT_WHERE } }) : 0,
  ]);
  if (recipes !== recipeIds.length || articles !== articleIds.length || products !== productIds.length) {
    throw new Error("unpublished_item");
  }
}

async function assertPlacementsExist(placements: PlaylistPlacementInput[]) {
  const verticalIds = placements.flatMap((item) => item.slot === "vertical" && item.verticalId ? [item.verticalId] : []);
  if (!verticalIds.length) return;
  const count = await db.vertical.count({ where: { id: { in: verticalIds } } });
  if (count !== new Set(verticalIds).size) throw new Error("placement_missing");
}

function publicItemSelect() {
  return {
    recipe: {
      select: {
        id: true, slug: true, titleFa: true, titleEn: true, published: true,
        approvalStatus: true, partnerId: true, partner: { select: { status: true } },
        variations: { where: { published: true }, select: { id: true }, take: 1 },
      },
    },
    article: { select: { id: true, slug: true, titleFa: true, titleEn: true, published: true } },
    product: {
      select: {
        id: true, slug: true, nameFa: true, nameEn: true, published: true,
        approvalStatus: true, partnerId: true, partner: { select: { status: true } },
        inStock: true, stockQuantity: true, reservedQuantity: true,
      },
    },
  } as const;
}

function itemChoice(item: {
  id: string;
  position: number;
  contentType: string;
  contentId: string;
  noteFa?: string | null;
  noteEn?: string | null;
  badgeFa?: string | null;
  badgeEn?: string | null;
  recipe: null | { id: string; slug: string; titleFa: string; titleEn: string; published: boolean; approvalStatus: string; partnerId: string | null; partner: { status: string } | null; variations: { id: string }[] };
  article: null | { id: string; slug: string; titleFa: string; titleEn: string; published: boolean };
  product: null | { id: string; slug: string; nameFa: string; nameEn: string; published: boolean; approvalStatus: string; partnerId: string | null; partner: { status: string } | null; inStock: boolean; stockQuantity: number | null; reservedQuantity: number };
}): AdminPlaylistItem | null {
  const editorial = {
    noteFa: item.noteFa ?? null,
    noteEn: item.noteEn ?? null,
    badgeFa: item.badgeFa ?? null,
    badgeEn: item.badgeEn ?? null,
  };
  if (item.recipe) return { id: item.recipe.id, slug: item.recipe.slug, titleFa: item.recipe.titleFa, titleEn: item.recipe.titleEn, type: "recipe", public: recipeIsPublic(item.recipe), position: item.position, ...editorial };
  if (item.article) return { id: item.article.id, slug: item.article.slug, titleFa: item.article.titleFa, titleEn: item.article.titleEn, type: "article", public: item.article.published, position: item.position, ...editorial };
  if (item.product) return {
    id: item.product.id, slug: item.product.slug, titleFa: item.product.nameFa, titleEn: item.product.nameEn,
    type: "product", public: productIsPublic(item.product), inStock: item.product.inStock &&
      (item.product.stockQuantity === null || item.product.stockQuantity - item.product.reservedQuantity > 0),
    position: item.position, ...editorial,
  };
  if (item.contentType === "recipe" || item.contentType === "article" || item.contentType === "product") {
    return {
      id: item.contentId,
      slug: "",
      titleFa: "محتوا حذف شده است",
      titleEn: "Content was deleted",
      type: item.contentType,
      public: false,
      missing: true,
      position: item.position,
      ...editorial,
    };
  }
  return null;
}

async function resolveDraftItems(items: PlaylistItemInput[]): Promise<AdminPlaylistItem[]> {
  const recipeIds = items.filter((item) => item.type === "recipe").map((item) => item.contentId);
  const articleIds = items.filter((item) => item.type === "article").map((item) => item.contentId);
  const productIds = items.filter((item) => item.type === "product").map((item) => item.contentId);
  const [recipes, articles, products] = await Promise.all([
    recipeIds.length ? db.recipe.findMany({ where: { id: { in: recipeIds } }, select: { ...publicItemSelect().recipe.select } }) : [],
    articleIds.length ? db.article.findMany({ where: { id: { in: articleIds } }, select: publicItemSelect().article.select }) : [],
    productIds.length ? db.product.findMany({ where: { id: { in: productIds } }, select: publicItemSelect().product.select }) : [],
  ]);
  const byKey = new Map<string, PlaylistContentChoice>();
  for (const row of recipes) byKey.set(`recipe:${row.id}`, { id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn, type: "recipe", public: recipeIsPublic(row) });
  for (const row of articles) byKey.set(`article:${row.id}`, { id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn, type: "article", public: row.published });
  for (const row of products) byKey.set(`product:${row.id}`, { id: row.id, slug: row.slug, titleFa: row.nameFa, titleEn: row.nameEn, type: "product", public: productIsPublic(row), inStock: row.inStock && (row.stockQuantity === null || row.stockQuantity - row.reservedQuantity > 0) });
  return items.flatMap((item, position) => {
    const choice = byKey.get(`${item.type}:${item.contentId}`);
    return choice ? [{
      ...choice,
      position,
      noteFa: item.noteFa ?? null,
      noteEn: item.noteEn ?? null,
      badgeFa: item.badgeFa ?? null,
      badgeEn: item.badgeEn ?? null,
    }] : [];
  });
}

const VALID_PLAYLIST_SLOTS = new Set<string>(["home", "index", "vertical", "recipes", "log", "shop"]);

function mapPlacements(rows: Array<{ slot: string; verticalId: string | null; position: number; enabled: boolean; startsAt: Date | null; endsAt: Date | null }>): AdminPlaylistPlacement[] {
  return rows.flatMap((row) => VALID_PLAYLIST_SLOTS.has(row.slot)
    ? [{ slot: row.slot as PlaylistSlot, verticalId: row.verticalId, position: row.position, enabled: row.enabled, startsAt: row.startsAt?.toISOString() ?? null, endsAt: row.endsAt?.toISOString() ?? null }]
    : []);
}

export async function getAdminPlaylistSetup(
  actorId: string,
  isAdmin: boolean,
  requestedPage = 1,
  requestedPageSize = 10,
): Promise<AdminPlaylistSetup> {
  const pageSize = [10, 20, 50].includes(requestedPageSize) ? requestedPageSize : 10;
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1;
  const where = isAdmin ? undefined : { createdById: actorId };
  try {
    const [total, verticals] = await Promise.all([
      db.contentPlaylist.count({ where }),
      db.vertical.findMany({ orderBy: [{ nameEn: "asc" }, { id: "asc" }], select: { id: true, nameFa: true, nameEn: true } }),
    ]);
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, pages);
    const rows = await db.contentPlaylist.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, slug: true, titleFa: true, titleEn: true, published: true, createdById: true,
        pendingData: true, updatedAt: true, _count: { select: { items: true } },
      },
    });
    /*
     * Load one page of collection records only. Content selection below uses
     * its own paginated search endpoint, so the panel never serializes the
     * full collection list or the full recipe/article/product catalogs.
     */
    const playlists = rows.map((row) => ({
      id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn,
      published: row.published, ownerId: row.createdById, pendingReview: Boolean(safePlaylistInput(row.pendingData)),
      updatedAt: row.updatedAt.toISOString(), itemCount: row._count.items,
    } satisfies AdminPlaylistListItem));
    return { playlists, verticals, page: safePage, pageSize, total, pages };
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return { playlists: [], verticals: [], page: 1, pageSize, total: 0, pages: 1 };
    throw error;
  }
}

export async function getAdminPlaylistById(id: string, actorId: string, isAdmin: boolean): Promise<AdminPlaylist | null> {
  try {
    const row = await db.contentPlaylist.findFirst({
      where: { id, ...(isAdmin ? {} : { createdById: actorId }) },
      include: {
        items: { orderBy: [{ position: "asc" }, { id: "asc" }], include: publicItemSelect() },
        placements: { orderBy: [{ slot: "asc" }, { position: "asc" }, { verticalId: "asc" }] },
      },
    });
    if (!row) return null;
    const pendingDraft = safePlaylistInput(row.pendingData);
    const pendingItems = pendingDraft ? await resolveDraftItems(pendingDraft.items) : [];
    return {
      id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn,
      descriptionFa: row.descriptionFa, descriptionEn: row.descriptionEn,
      kind: row.kind as AdminPlaylist["kind"], layout: row.layout as AdminPlaylist["layout"],
      coverImage: row.coverImage, coverAltFa: row.coverAltFa, coverAltEn: row.coverAltEn,
      metaTitleFa: row.metaTitleFa, metaTitleEn: row.metaTitleEn,
      metaDescriptionFa: row.metaDescriptionFa, metaDescriptionEn: row.metaDescriptionEn,
      socialImage: row.socialImage,
      relatedToolIds: readRelatedToolIds(row.relatedToolIds),
      showPageAfterEnd: row.showPageAfterEnd,
      published: row.published, ownerId: row.createdById, pendingReview: Boolean(pendingDraft),
      updatedAt: row.updatedAt.toISOString(),
      items: row.items.flatMap((item) => { const mapped = itemChoice(item); return mapped ? [mapped] : []; }),
      pendingDraft, pendingItems,
      placements: mapPlacements(row.placements),
    } satisfies AdminPlaylist;
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return null;
    throw error;
  }
}

export async function searchAdminPlaylistContent(args: {
  type: "recipe" | "article" | "product";
  query: string;
  page: number;
  pageSize: number;
  actorId: string;
  isAdmin: boolean;
}): Promise<AdminPlaylistSearchResult> {
  const { type, actorId, isAdmin } = args;
  const page = Number.isFinite(args.page) ? Math.max(1, Math.floor(args.page)) : 1;
  const pageSize = Number.isFinite(args.pageSize) ? Math.max(1, Math.min(40, Math.floor(args.pageSize))) : 20;
  const query = args.query.trim().slice(0, 120);
  const contains = query ? { contains: query, mode: "insensitive" as const } : undefined;
  const scope = !isAdmin;
  if (type === "recipe") {
    const publicWhere = PUBLIC_RECIPE_WHERE;
    const where = {
      ...(contains ? { OR: [{ titleFa: contains }, { titleEn: contains }, { slug: contains }] } : {}),
      ...(scope ? { AND: [{ OR: [{ ...publicWhere }, { authorId: actorId }] }] } : {}),
    };
    const [rows, total] = await Promise.all([
      db.recipe.findMany({ where, orderBy: [{ titleEn: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, slug: true, titleFa: true, titleEn: true, published: true, approvalStatus: true, partnerId: true, partner: { select: { status: true } }, variations: { where: { published: true }, select: { id: true }, take: 1 } } }),
      db.recipe.count({ where }),
    ]);
    return { items: rows.map((row) => ({ id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn, type, public: recipeIsPublic(row) })), page, pageSize, total, pages: Math.ceil(total / pageSize) };
  }
  if (type === "article") {
    const where = {
      ...(contains ? { OR: [{ titleFa: contains }, { titleEn: contains }, { slug: contains }] } : {}),
      ...(scope ? { AND: [{ OR: [{ published: true }, { authorId: actorId }] }] } : {}),
    };
    const [rows, total] = await Promise.all([
      db.article.findMany({ where, orderBy: [{ titleEn: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, slug: true, titleFa: true, titleEn: true, published: true } }),
      db.article.count({ where }),
    ]);
    return { items: rows.map((row) => ({ id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn, type, public: row.published })), page, pageSize, total, pages: Math.ceil(total / pageSize) };
  }
  const where = {
    ...(contains ? { OR: [{ nameFa: contains }, { nameEn: contains }, { slug: contains }] } : {}),
    ...(scope ? { AND: [PUBLIC_PRODUCT_WHERE] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.product.findMany({ where, orderBy: [{ nameEn: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, slug: true, nameFa: true, nameEn: true, published: true, approvalStatus: true, partnerId: true, partner: { select: { status: true } }, inStock: true, stockQuantity: true, reservedQuantity: true } }),
    db.product.count({ where }),
  ]);
  return { items: rows.map((row) => ({ id: row.id, slug: row.slug, titleFa: row.nameFa, titleEn: row.nameEn, type, public: productIsPublic(row), inStock: row.inStock && (row.stockQuantity === null || row.stockQuantity - row.reservedQuantity > 0) })), page, pageSize, total, pages: Math.ceil(total / pageSize) };
}

type PublicPlaylistRow = {
  id: string; slug: string; titleFa: string; titleEn: string;
  descriptionFa: string | null; descriptionEn: string | null;
  kind: string; layout: string; coverImage: string | null; coverAltFa: string | null; coverAltEn: string | null;
  metaTitleFa: string | null; metaTitleEn: string | null; metaDescriptionFa: string | null; metaDescriptionEn: string | null; socialImage: string | null;
  relatedToolIds: unknown;
  showPageAfterEnd: boolean; updatedAt: Date;
  items: Array<{
    id: string; position: number;
    noteFa: string | null; noteEn: string | null; badgeFa: string | null; badgeEn: string | null;
    recipe: null | { id: string; slug: string; published: boolean; approvalStatus: string; partnerId: string | null; partner: { status: string } | null; variations: { id: string }[] };
    article: null | { id: string; slug: string; published: boolean };
    product: null | { id: string; slug: string; published: boolean; approvalStatus: string; partnerId: string | null; partner: { status: string } | null };
  }>;
  placements: Array<{ slot: string; verticalId: string | null; position: number; enabled: boolean; startsAt: Date | null; endsAt: Date | null }>;
};

function mapPublicPlaylist(row: PublicPlaylistRow): PublicPlaylistSummary | null {
  const visible = row.items.filter((item) => item.recipe ? recipeIsPublic(item.recipe)
    : item.article ? item.article.published
      : Boolean(item.product && productIsPublic(item.product)));
  if (visible.length === 0) return null;
  return {
    id: row.id, slug: row.slug, titleFa: row.titleFa, titleEn: row.titleEn,
    descriptionFa: row.descriptionFa, descriptionEn: row.descriptionEn,
    kind: row.kind as PublicPlaylistSummary["kind"], layout: row.layout as PublicPlaylistSummary["layout"],
    coverImage: row.coverImage, coverAltFa: row.coverAltFa, coverAltEn: row.coverAltEn,
    metaTitleFa: row.metaTitleFa, metaTitleEn: row.metaTitleEn,
    metaDescriptionFa: row.metaDescriptionFa, metaDescriptionEn: row.metaDescriptionEn,
    socialImage: row.socialImage, relatedToolIds: readRelatedToolIds(row.relatedToolIds),
    recipeCount: visible.filter((item) => Boolean(item.recipe)).length,
    articleCount: visible.filter((item) => Boolean(item.article)).length,
    productCount: visible.filter((item) => Boolean(item.product)).length,
    updatedAt: row.updatedAt.toISOString(), placements: mapPlacements(row.placements),
  };
}

const publicPlaylistInclude = {
  items: { orderBy: [{ position: "asc" as const }, { id: "asc" as const }], select: {
    id: true, position: true, noteFa: true, noteEn: true, badgeFa: true, badgeEn: true,
    recipe: { select: { id: true, slug: true, published: true, approvalStatus: true, partnerId: true, partner: { select: { status: true } }, variations: { where: { published: true }, select: { id: true }, take: 1 } } },
    article: { select: { id: true, slug: true, published: true } },
    product: { select: { id: true, slug: true, published: true, approvalStatus: true, partnerId: true, partner: { select: { status: true } } } },
  } },
  placements: { where: { enabled: true }, orderBy: [{ slot: "asc" as const }, { position: "asc" as const }, { verticalId: "asc" as const }] },
} satisfies Prisma.ContentPlaylistInclude;

function activePlacementWhere(slot?: PlaylistSlot, verticalId?: string) {
  const now = new Date();
  return {
    enabled: true,
    ...(slot ? { slot } : {}),
    ...(verticalId ? { verticalId } : {}),
    AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
  };
}

async function readPublicPlaylists(slug?: string, slot: PlaylistSlot = "index", verticalId?: string): Promise<PublicPlaylistSummary[]> {
  try {
    const rows = await db.contentPlaylist.findMany({
      where: { published: true, ...(slug ? { slug } : {}), placements: { some: activePlacementWhere(slot, verticalId) } },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }], include: publicPlaylistInclude,
    });
    return rows.map((row) => mapPublicPlaylist(row as unknown as PublicPlaylistRow)).filter((row): row is PublicPlaylistSummary => Boolean(row));
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return [];
    throw error;
  }
}

export async function listPublicPlaylists(slot: PlaylistSlot = "index", verticalId?: string): Promise<PublicPlaylistSummary[]> {
  return withMemoryCache(`playlists:${slot}:${verticalId ?? ""}`, 120_000, async () => {
    const rows = await readPublicPlaylists(undefined, slot, verticalId);
    return rows.sort((a, b) => {
      const aPosition = a.placements.find((placement) => placement.slot === slot && (slot !== "vertical" || placement.verticalId === verticalId))?.position ?? Number.MAX_SAFE_INTEGER;
      const bPosition = b.placements.find((placement) => placement.slot === slot && (slot !== "vertical" || placement.verticalId === verticalId))?.position ?? Number.MAX_SAFE_INTEGER;
      return aPosition - bPosition || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
    });
  });
}

/** Published collection landing pages remain indexable even without a shelf placement. */
export async function listIndexablePublicPlaylistPages(): Promise<PublicPlaylistSummary[]> {
  try {
    const rows = await db.contentPlaylist.findMany({
      where: { published: true },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      include: publicPlaylistInclude,
    });
    return rows
      .map((row) => {
        const mapped = mapPublicPlaylist(row as unknown as PublicPlaylistRow);
        if (!mapped) return null;
        return playlistPageIsVisibleAfterSchedule(row.showPageAfterEnd, row.placements) ? mapped : null;
      })
      .filter((row): row is PublicPlaylistSummary => Boolean(row));
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return [];
    throw error;
  }
}

export const getPublicPlaylist = cache(async (slug: string): Promise<PublicPlaylistSummary | null> => {
  try {
    const row = await db.contentPlaylist.findFirst({ where: { slug, published: true }, include: publicPlaylistInclude });
    if (!row) return null;
    const mapped = mapPublicPlaylist(row as unknown as PublicPlaylistRow);
    if (!mapped) return null;
    if (!playlistPageIsVisibleAfterSchedule(row.showPageAfterEnd, row.placements)) return null;
    return mapped;
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return null;
    throw error;
  }
});

export const listPublicPlaylistsForRecipe = cache(async (recipeSlug: string): Promise<PublicPlaylistSummary[]> => {
  const slug = recipeSlug.trim();
  if (!slug) return [];
  return withMemoryCache(`playlists:recipe:${slug}`, 60_000, async () => {
    try {
      const rows = await db.contentPlaylist.findMany({
        where: {
          published: true,
          items: { some: { recipe: { slug } } },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        include: publicPlaylistInclude,
      });
      return rows
        .map((row) => {
          const mapped = mapPublicPlaylist(row as unknown as PublicPlaylistRow);
          if (!mapped) return null;
          return playlistPageIsVisibleAfterSchedule(row.showPageAfterEnd, row.placements) ? mapped : null;
        })
        .filter((row): row is PublicPlaylistSummary => Boolean(row));
    } catch (error) {
      if (isPlaylistSchemaMissing(error)) return [];
      throw error;
    }
  });
});

export const listPublicPlaylistsForArticle = cache(async (articleSlug: string): Promise<PublicPlaylistSummary[]> => {
  if (!articleSlug.trim()) return [];
  try {
    const rows = await db.contentPlaylist.findMany({
      where: {
        published: true,
        items: { some: { article: { slug: articleSlug } } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      include: publicPlaylistInclude,
    });
    return rows
      .map((row) => {
        const mapped = mapPublicPlaylist(row as unknown as PublicPlaylistRow);
        if (!mapped) return null;
        return playlistPageIsVisibleAfterSchedule(row.showPageAfterEnd, row.placements) ? mapped : null;
      })
      .filter((row): row is PublicPlaylistSummary => Boolean(row));
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return [];
    throw error;
  }
});

export const listPublicPlaylistsByCreator = cache(async (creatorId: string): Promise<PublicPlaylistSummary[]> => {
  if (!creatorId.trim()) return [];
  try {
    const rows = await db.contentPlaylist.findMany({
      where: { published: true, createdById: creatorId },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      include: publicPlaylistInclude,
    });
    return rows.flatMap((row) => {
      const mapped = mapPublicPlaylist(row as unknown as PublicPlaylistRow);
      if (!mapped) return [];
      return playlistPageIsVisibleAfterSchedule(row.showPageAfterEnd, row.placements) ? [mapped] : [];
    });
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return [];
    throw error;
  }
});

/** Fetch only the public references for one standalone collection page. */
export const getPublicPlaylistDetail = cache(async (slug: string): Promise<PublicPlaylistDetail | null> => {
  try {
    const row = await db.contentPlaylist.findFirst({ where: { slug, published: true }, include: publicPlaylistInclude });
    if (!row) return null;
    const source = row as unknown as PublicPlaylistRow;
    const summary = mapPublicPlaylist(source);
    if (!summary || !playlistPageIsVisibleAfterSchedule(row.showPageAfterEnd, row.placements)) return null;
    const items = source.items.flatMap((item): PublicPlaylistDetail["items"] => {
      const editorial = {
        noteFa: item.noteFa ?? null,
        noteEn: item.noteEn ?? null,
        badgeFa: item.badgeFa ?? null,
        badgeEn: item.badgeEn ?? null,
      };
      if (item.recipe && recipeIsPublic(item.recipe)) return [{ id: item.id, position: item.position, kind: "recipe", slug: item.recipe.slug, ...editorial }];
      if (item.article?.published) return [{ id: item.id, position: item.position, kind: "article", slug: item.article.slug, ...editorial }];
      if (item.product && productIsPublic(item.product)) return [{ id: item.id, position: item.position, kind: "product", slug: item.product.slug, ...editorial }];
      return [];
    });
    return { ...summary, items };
  } catch (error) {
    if (isPlaylistSchemaMissing(error)) return null;
    throw error;
  }
});

export async function createAdminPlaylist(input: PlaylistWriteInput, actorId: string, isAdmin: boolean): Promise<{ id: string }> {
  await assertItemsExist(input.items);
  await assertPlacementsExist(input.placements);
  if (input.published && !isAdmin) throw new Error("admin_publish_required");
  if (input.published) await assertItemsPublic(input.items);
  const row = await db.contentPlaylist.create({
    data: {
      ...playlistData({ ...input, published: isAdmin && input.published }),
      createdById: actorId,
      items: { create: input.items.map(itemCreate) },
      placements: { create: input.placements.map(placementCreate) },
    }, select: { id: true },
  });
  if (isAdmin && input.published) bumpMemoryCacheVersion();
  return row;
}

export async function updateAdminPlaylist(id: string, input: PlaylistWriteInput, actorId: string, isAdmin: boolean): Promise<void> {
  const current = await db.contentPlaylist.findUnique({ where: { id }, select: { createdById: true, published: true } });
  if (!current || (!isAdmin && current.createdById !== actorId)) throw new Error("playlist_forbidden");
  if (!isAdmin && current.published) {
    await assertItemsExist(input.items);
    await assertPlacementsExist(input.placements);
    const pendingDraft = { ...input, published: true };
    await db.contentPlaylist.update({ where: { id }, data: { pendingData: pendingDraft } });
    return;
  }
  if (input.published && !isAdmin) throw new Error("admin_publish_required");
  await assertItemsExist(input.items);
  await assertPlacementsExist(input.placements);
  if (input.published) await assertItemsPublic(input.items);
  await db.$transaction(async (tx) => {
    await Promise.all([
      tx.contentPlaylist.update({ where: { id }, data: { ...playlistData(input), pendingData: Prisma.DbNull } }),
      tx.contentPlaylistItem.deleteMany({ where: { playlistId: id } }),
      tx.contentPlaylistPlacement.deleteMany({ where: { playlistId: id } }),
    ]);
    await Promise.all([
      tx.contentPlaylistItem.createMany({ data: input.items.map((item, position) => ({ playlistId: id, ...itemCreate(item, position) })) }),
      input.placements.length
        ? tx.contentPlaylistPlacement.createMany({ data: input.placements.map((placement) => ({ playlistId: id, ...placementCreate(placement) })) })
        : Promise.resolve(),
    ]);
  }, TX_OPTS);
  if (current.published || input.published) bumpMemoryCacheVersion();
}

export async function deleteAdminPlaylist(id: string, actorId: string, isAdmin: boolean): Promise<void> {
  if (!isAdmin) {
    const row = await db.contentPlaylist.findUnique({ where: { id }, select: { createdById: true, published: true } });
    if (!row || row.createdById !== actorId) throw new Error("playlist_forbidden");
    if (row.published) throw new Error("admin_required");
  }
  await db.contentPlaylist.delete({ where: { id } });
  bumpMemoryCacheVersion();
}

export async function discardPendingPlaylistDraft(id: string): Promise<void> {
  await db.contentPlaylist.update({ where: { id }, data: { pendingData: Prisma.DbNull } });
}
