import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { playlistWriteSchema } from "@/lib/playlists";
import {
  createAdminPlaylist,
  deleteAdminPlaylist,
  getAdminPlaylistById,
  getAdminPlaylistSetup,
  getPublicPlaylist,
  getPublicPlaylistDetail,
  listPublicPlaylists,
  updateAdminPlaylist,
} from "@/lib/repositories/playlists";

const token = `bwcoll${Date.now().toString(36)}`;
const playlistPrefix = `${token}-`;
const emails = { admin: `${token}-admin@test.byte`, editor: `${token}-editor@test.byte`, other: `${token}-other@test.byte` };
let adminId = "";
let editorId = "";
let otherEditorId = "";
let verticalId = "";
let recipeId = "";
let articleId = "";
let productId = "";
let draftProductId = "";
const playlistIds: string[] = [];

const input = (args: {
  slug: string; kind: "recipe" | "article" | "product" | "mixed";
  items: Array<{ type: "recipe" | "article" | "product"; contentId: string }>;
  published?: boolean;
  position?: number;
  layout?: "ordered" | "grouped";
  titleFa?: string;
}) => playlistWriteSchema.parse({
  slug: `${playlistPrefix}${args.slug}`,
  titleFa: args.titleFa ?? `مجموعهٔ ${args.slug}`,
  titleEn: `Collection ${args.slug}`,
  descriptionFa: "توضیح فارسی",
  descriptionEn: "English description",
  kind: args.kind,
  layout: args.layout ?? (args.kind === "mixed" ? "grouped" : "ordered"),
  coverImage: "/uploads/collection-test.webp",
  coverAltFa: "تصویر آزمایشی مجموعه",
  coverAltEn: "Test collection cover",
  metaTitleFa: "عنوان جست‌وجوی فارسی",
  metaTitleEn: "English search title",
  metaDescriptionFa: "توضیح جست‌وجوی فارسی",
  metaDescriptionEn: "English search description",
  socialImage: "https://byte.food/media/collection.webp",
  published: args.published ?? true,
  placements: [{ slot: "index", position: args.position ?? 0, enabled: true }],
  items: args.items,
});

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
  const [admin, editor, other] = await Promise.all([
    db.user.create({ data: { email: emails.admin, username: `${token}adm`, role: "admin", passwordHash: "test-only" } }),
    db.user.create({ data: { email: emails.editor, username: `${token}ed`, role: "editor", passwordHash: "test-only" } }),
    db.user.create({ data: { email: emails.other, username: `${token}ed2`, role: "editor", passwordHash: "test-only" } }),
  ]);
  adminId = admin.id;
  editorId = editor.id;
  otherEditorId = other.id;

  const vertical = await db.vertical.create({ data: {
    id: token,
    nameFa: "دنیای آزمایشی مجموعه",
    nameEn: "Collection test world",
    color: "mustard",
    taglineFa: "آزمایش",
    taglineEn: "Test",
  } });
  verticalId = vertical.id;
  const article = await db.article.create({ data: {
    slug: `${playlistPrefix}article`, verticalId,
    titleFa: "مقالهٔ آزمایشی مجموعه", titleEn: "Collection test article",
    excerptFa: "خلاصه", excerptEn: "Excerpt", bodyFa: [], bodyEn: [],
    cover: "/placeholder.svg", publishDate: new Date(), published: true,
    relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  articleId = article.id;
  const recipe = await db.recipe.create({ data: {
    slug: `${playlistPrefix}recipe`, verticalId,
    titleFa: "دستور آزمایشی مجموعه", titleEn: "Collection test recipe",
    descriptionFa: "توضیح", descriptionEn: "Description", storyFa: [], storyEn: [],
    image: "/placeholder.svg", difficulty: "easy", prepMin: 5, cookMin: 10,
    relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [], authorId: editorId,
    variations: { create: {
      slug: "classic", nameFa: "روایت کلاسیک", nameEn: "Classic",
      source: "BYTE test", targetPieces: 1, targetWeightPerPieceG: 100,
      fermentType: "none", fermentHours: 0, fermentTempC: 22, steps: [], published: true,
    } },
  } });
  recipeId = recipe.id;
  const product = await db.product.create({ data: {
    slug: `${playlistPrefix}product`, verticalId,
    nameFa: "محصول ناموجود آزمایشی", nameEn: "Out-of-stock test product",
    blurbFa: "معرفی", blurbEn: "Description", published: true,
    inStock: false, stockQuantity: 0,
    relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  productId = product.id;
  const draftProduct = await db.product.create({ data: {
    slug: `${playlistPrefix}draft-product`, verticalId,
    nameFa: "محصول پیش‌نویس", nameEn: "Draft product", blurbFa: "", blurbEn: "",
    published: false, relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  draftProductId = draftProduct.id;
});

afterAll(async () => {
  await db.contentPlaylist.deleteMany({ where: { slug: { startsWith: playlistPrefix } } });
  await db.product.deleteMany({ where: { id: { in: [productId, draftProductId].filter(Boolean) } } });
  await db.article.deleteMany({ where: { id: articleId || "__none__" } });
  await db.recipe.deleteMany({ where: { id: recipeId || "__none__" } });
  if (verticalId) await db.vertical.deleteMany({ where: { id: verticalId } });
  await db.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
});

describe("thematic collections against isolated PostgreSQL", () => {
  it("publishes recipe, article, product, and grouped mixed collections with stable placement order", async () => {
    const recipeOnly = await createAdminPlaylist(input({ slug: "recipe", kind: "recipe", items: [{ type: "recipe", contentId: recipeId }], position: 30 }), adminId, true);
    const articleOnly = await createAdminPlaylist(input({ slug: "article", kind: "article", items: [{ type: "article", contentId: articleId }], position: 20 }), adminId, true);
    const productOnly = await createAdminPlaylist(input({ slug: "product", kind: "product", items: [{ type: "product", contentId: productId }], position: 10 }), adminId, true);
    const mixed = await createAdminPlaylist(input({ slug: "mixed", kind: "mixed", items: [
      { type: "article", contentId: articleId },
      { type: "product", contentId: productId },
      { type: "recipe", contentId: recipeId },
    ], position: 15 }), adminId, true);
    const mixedOrdered = await createAdminPlaylist(input({ slug: "mixed-ordered", kind: "mixed", layout: "ordered", items: [
      { type: "product", contentId: productId },
      { type: "recipe", contentId: recipeId },
      { type: "article", contentId: articleId },
    ], position: 16 }), adminId, true);
    playlistIds.push(recipeOnly.id, articleOnly.id, productOnly.id, mixed.id, mixedOrdered.id);

    const ordered = (await listPublicPlaylists("index")).filter((row) => row.slug.startsWith(playlistPrefix));
    expect(ordered.map((row) => row.slug)).toEqual([
      `${playlistPrefix}product`, `${playlistPrefix}mixed`, `${playlistPrefix}mixed-ordered`, `${playlistPrefix}article`, `${playlistPrefix}recipe`,
    ]);
    expect(await getPublicPlaylist(`${playlistPrefix}mixed`)).toMatchObject({
      kind: "mixed", layout: "grouped", recipeCount: 1, articleCount: 1, productCount: 1,
      coverAltFa: "تصویر آزمایشی مجموعه", metaTitleEn: "English search title",
    });
    expect(await getPublicPlaylistDetail(`${playlistPrefix}mixed`)).toMatchObject({ items: [
      { kind: "article", slug: `${playlistPrefix}article` },
      { kind: "product", slug: `${playlistPrefix}product` },
      { kind: "recipe", slug: `${playlistPrefix}recipe` },
    ] });
    expect(await getPublicPlaylist(`${playlistPrefix}mixed-ordered`)).toMatchObject({ kind: "mixed", layout: "ordered" });
    expect(await getPublicPlaylistDetail(`${playlistPrefix}mixed-ordered`)).toMatchObject({ items: [
      { kind: "product", slug: `${playlistPrefix}product` },
      { kind: "recipe", slug: `${playlistPrefix}recipe` },
      { kind: "article", slug: `${playlistPrefix}article` },
    ] });
    expect((await getAdminPlaylistById(productOnly.id, adminId, true))?.items[0]).toMatchObject({
      type: "product", public: true, inStock: false,
    });
    await expect(createAdminPlaylist(input({ slug: "draft-item-publish", kind: "product", items: [{ type: "product", contentId: draftProductId }] }), adminId, true)).rejects.toThrow("unpublished_item");
  });

  it("isolates editor drafts, requires admin approval, and rejects other-owner edits", async () => {
    const draftInput = input({ slug: "editor-owned", kind: "product", items: [{ type: "product", contentId: productId }], published: false });
    const created = await createAdminPlaylist(draftInput, editorId, false);
    playlistIds.push(created.id);
    expect(await getAdminPlaylistSetup(editorId, false)).toMatchObject({
      playlists: [{ id: created.id, published: false, ownerId: editorId, itemCount: 1 }], page: 1, pageSize: 10, total: 1,
    });
    expect(await getAdminPlaylistById(created.id, editorId, false)).toMatchObject({ id: created.id, items: [{ type: "product", id: productId }] });
    expect(await getAdminPlaylistById(created.id, otherEditorId, false)).toBeNull();
    expect((await getAdminPlaylistSetup(otherEditorId, false)).playlists.some((row) => row.id === created.id)).toBe(false);
    expect((await getAdminPlaylistSetup(adminId, true)).playlists.some((row) => row.id === created.id)).toBe(true);
    await expect(createAdminPlaylist(input({ slug: "editor-cannot-publish", kind: "product", items: [{ type: "product", contentId: productId }] }), editorId, false)).rejects.toThrow("admin_publish_required");
    await expect(updateAdminPlaylist(playlistIds[0], draftInput, editorId, false)).rejects.toThrow("playlist_forbidden");

    await updateAdminPlaylist(created.id, { ...draftInput, published: true }, adminId, true);
    const editorProposal = { ...draftInput, titleFa: "ویرایش پیشنهادی ادیتور" };
    await updateAdminPlaylist(created.id, editorProposal, editorId, false);
    expect(await getPublicPlaylist(`${playlistPrefix}editor-owned`)).toMatchObject({ titleFa: "مجموعهٔ editor-owned" });
    expect((await getAdminPlaylistSetup(adminId, true)).playlists.find((row) => row.id === created.id)).toMatchObject({ pendingReview: true, published: true });
    await updateAdminPlaylist(created.id, { ...editorProposal, published: true }, adminId, true);
    expect(await getPublicPlaylist(`${playlistPrefix}editor-owned`)).toMatchObject({ titleFa: "ویرایش پیشنهادی ادیتور" });
    expect((await getAdminPlaylistSetup(adminId, true)).playlists.find((row) => row.id === created.id)?.pendingReview).toBe(false);
    await expect(deleteAdminPlaylist(created.id, editorId, false)).rejects.toThrow("admin_required");
    await expect(deleteAdminPlaylist(created.id, otherEditorId, false)).rejects.toThrow("playlist_forbidden");

    const removableDraft = await createAdminPlaylist(input({ slug: "removable-draft", kind: "product", items: [{ type: "product", contentId: productId }], published: false }), editorId, false);
    playlistIds.push(removableDraft.id);
    await deleteAdminPlaylist(removableDraft.id, editorId, false);
    await expect(db.contentPlaylist.findUnique({ where: { id: removableDraft.id } })).resolves.toBeNull();
  });

  it("honors scheduled placements and retains a deleted-content notice without a public blank card", async () => {
    const scheduled = input({ slug: "scheduled", kind: "article", items: [{ type: "article", contentId: articleId }] });
    scheduled.placements[0].startsAt = new Date(Date.now() + 86_400_000).toISOString();
    scheduled.showPageAfterEnd = false;
    const created = await createAdminPlaylist(scheduled, adminId, true);
    playlistIds.push(created.id);
    expect((await listPublicPlaylists("index")).some((row) => row.id === created.id)).toBe(false);

    await updateAdminPlaylist(created.id, {
      ...scheduled,
      placements: [{ ...scheduled.placements[0], startsAt: null, endsAt: new Date(Date.now() - 1000).toISOString() }],
    }, adminId, true);
    expect(await getPublicPlaylist(`${playlistPrefix}scheduled`)).toBeNull();

    await db.product.delete({ where: { id: productId } });
    const deletedChoice = (await getAdminPlaylistById(playlistIds[2], adminId, true))?.items[0];
    expect(deletedChoice).toMatchObject({ type: "product", missing: true, public: false });
    const dangling = await db.contentPlaylistItem.findFirst({ where: { playlistId: playlistIds[2] }, select: { contentType: true, contentId: true, productId: true } });
    expect(dangling).toMatchObject({ contentType: "product", contentId: productId, productId: null });
    expect(await getPublicPlaylist(`${playlistPrefix}product`)).toBeNull();
    expect(await getPublicPlaylist(`${playlistPrefix}mixed`)).toMatchObject({ recipeCount: 1, articleCount: 1, productCount: 0 });
  });
});
