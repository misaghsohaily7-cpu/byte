import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import { GET, POST } from "./route";
import { GET as GET_SEARCH } from "./search/route";
import { GET as GET_DETAIL, PATCH } from "./[id]/route";

vi.mock("@/lib/admin-guard", () => ({ requirePanelOrCreator: vi.fn() }));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: vi.fn(() => []) }));

const token = `bwapi${Date.now().toString(36)}`;
const slug = `${token}-collection`;
let editorId = "";
let otherEditorId = "";
let adminId = "";
let productId = "";
let secondProductId = "";
let playlistId = "";

function useRole(role: string, userId: string) {
  vi.mocked(requirePanelOrCreator).mockResolvedValue({
    ok: true, userId, role, isCreator: false, creatorOnly: role !== "admin",
  });
}

function request(body?: unknown) {
  return new Request("http://localhost/api/admin/playlists", {
    method: body ? "POST" : "GET",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
}

beforeAll(async () => {
  const [editor, other, admin] = await Promise.all([
    db.user.create({ data: { email: `${token}-editor@test.byte`, username: `${token}e`, role: "editor", passwordHash: "test-only" } }),
    db.user.create({ data: { email: `${token}-other@test.byte`, username: `${token}o`, role: "editor", passwordHash: "test-only" } }),
    db.user.create({ data: { email: `${token}-admin@test.byte`, username: `${token}a`, role: "admin", passwordHash: "test-only" } }),
  ]);
  editorId = editor.id;
  otherEditorId = other.id;
  adminId = admin.id;
  const product = await db.product.create({ data: {
    slug: `${token}-product`, nameFa: "محصول آزمون API", nameEn: "API test product",
    blurbFa: "", blurbEn: "", relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  productId = product.id;
  const secondProduct = await db.product.create({ data: {
    slug: `secondary-${Date.now().toString(36)}`, nameFa: "محصول دوم آزمون", nameEn: "Second API test product",
    blurbFa: "", blurbEn: "", relatedRecipeIds: [], relatedArticleIds: [], relatedProductIds: [],
  } });
  secondProductId = secondProduct.id;
});

beforeEach(() => vi.mocked(requirePanelOrCreator).mockReset());

afterAll(async () => {
  if (playlistId) await db.contentPlaylist.deleteMany({ where: { id: playlistId } });
  if (secondProductId) await db.product.deleteMany({ where: { id: secondProductId } });
  if (productId) await db.product.deleteMany({ where: { id: productId } });
  await db.user.deleteMany({ where: { email: { startsWith: token } } });
});

describe("playlist admin API authorization", () => {
  it("lets editors manage only their own drafts and requires admin publication", async () => {
    useRole("editor", editorId);
    const createdResponse = await POST(request({
      slug, titleFa: "مجموعهٔ API", titleEn: "API collection", kind: "product", layout: "ordered",
      published: true,
      items: [{ type: "product", contentId: productId }],
      placements: [{ slot: "index", position: 0, enabled: true }],
    }));
    expect(createdResponse.status).toBe(201);
    playlistId = (await createdResponse.json() as { id: string }).id;
    expect(await db.contentPlaylist.findUnique({ where: { id: playlistId }, select: { published: true, createdById: true } })).toEqual({ published: false, createdById: editorId });

    const ownList = await GET(new Request("http://localhost/api/admin/playlists"));
    expect(await ownList.json()).toMatchObject({
      playlists: [{ id: playlistId, itemCount: 1 }], page: 1, pageSize: 10, total: 1,
    });
    const ownDetails = await GET_DETAIL(new Request(`http://localhost/api/admin/playlists/${playlistId}`), { params: Promise.resolve({ id: playlistId }) });
    expect(await ownDetails.json()).toMatchObject({ id: playlistId, items: [{ type: "product", id: productId }] });

    useRole("editor", otherEditorId);
    const foreignDetails = await GET_DETAIL(new Request(`http://localhost/api/admin/playlists/${playlistId}`), { params: Promise.resolve({ id: playlistId }) });
    expect(foreignDetails.status).toBe(404);
    const foreignPatch = await PATCH(new Request(`http://localhost/api/admin/playlists/${playlistId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, titleFa: "ویرایش غیرمجاز", titleEn: "Forbidden edit", kind: "product", layout: "ordered", published: false, items: [{ type: "product", contentId: productId }], placements: [] }),
    }), { params: Promise.resolve({ id: playlistId }) });
    expect(foreignPatch.status).toBe(404);

    useRole("editor", editorId);
    const publishAttempt = await PATCH(new Request(`http://localhost/api/admin/playlists/${playlistId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, titleFa: "ویرایش ادیتور", titleEn: "Editor edit", kind: "product", layout: "ordered", published: true, items: [{ type: "product", contentId: productId }], placements: [] }),
    }), { params: Promise.resolve({ id: playlistId }) });
    expect(publishAttempt.status).toBe(200);
    expect((await db.contentPlaylist.findUniqueOrThrow({ where: { id: playlistId }, select: { published: true } })).published).toBe(false);

    useRole("admin", adminId);
    const adminPatch = await PATCH(new Request(`http://localhost/api/admin/playlists/${playlistId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, titleFa: "منتشرشده", titleEn: "Published", kind: "product", layout: "ordered", published: true, items: [{ type: "product", contentId: productId }], placements: [] }),
    }), { params: Promise.resolve({ id: playlistId }) });
    expect(adminPatch.status).toBe(200);
    expect((await db.contentPlaylist.findUniqueOrThrow({ where: { id: playlistId }, select: { published: true } })).published).toBe(true);

    const reorder = await PATCH(new Request(`http://localhost/api/admin/playlists/${playlistId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, titleFa: "منتشرشده", titleEn: "Published", kind: "product", layout: "ordered", published: true,
        items: [{ type: "product", contentId: secondProductId }, { type: "product", contentId: productId }], placements: [] }),
    }), { params: Promise.resolve({ id: playlistId }) });
    expect(reorder.status).toBe(200);
    const reordered = await GET_DETAIL(new Request(`http://localhost/api/admin/playlists/${playlistId}`), { params: Promise.resolve({ id: playlistId }) });
    expect(await reordered.json()).toMatchObject({ items: [
      { type: "product", id: secondProductId, position: 0 },
      { type: "product", id: productId, position: 1 },
    ] });

    const removeItem = await PATCH(new Request(`http://localhost/api/admin/playlists/${playlistId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, titleFa: "منتشرشده", titleEn: "Published", kind: "product", layout: "ordered", published: true,
        items: [{ type: "product", contentId: secondProductId }], placements: [] }),
    }), { params: Promise.resolve({ id: playlistId }) });
    expect(removeItem.status).toBe(200);
    const afterRemoval = await GET_DETAIL(new Request(`http://localhost/api/admin/playlists/${playlistId}`), { params: Promise.resolve({ id: playlistId }) });
    expect(await afterRemoval.json()).toMatchObject({ items: [{ type: "product", id: secondProductId, position: 0 }] });
  });

  it("rejects regular users at the API boundary", async () => {
    useRole("user", otherEditorId);
    const response = await POST(request({
      slug: `${token}-user-attempt`, titleFa: "غیرمجاز", titleEn: "Forbidden", kind: "product", layout: "ordered",
      published: false, items: [], placements: [],
    }));
    expect(response.status).toBe(403);
    const list = await GET(new Request("http://localhost/api/admin/playlists"));
    expect(list.status).toBe(403);
    const details = await GET_DETAIL(new Request(`http://localhost/api/admin/playlists/${playlistId}`), { params: Promise.resolve({ id: playlistId }) });
    expect(details.status).toBe(403);
  });

  it("searches content choices and rejects invalid types or non-panel roles", async () => {
    useRole("admin", adminId);
    const search = await GET_SEARCH(new Request(`http://localhost/api/admin/playlists/search?type=product&q=${encodeURIComponent(token)}&page=1&pageSize=1`));
    expect(search.status).toBe(200);
    expect(await search.json()).toMatchObject({
      page: 1,
      pageSize: 1,
      total: 1,
      pages: 1,
      items: [{ id: productId, type: "product" }],
    });

    const invalidType = await GET_SEARCH(new Request("http://localhost/api/admin/playlists/search?type=all"));
    expect(invalidType.status).toBe(400);

    useRole("user", otherEditorId);
    const regularUser = await GET_SEARCH(new Request("http://localhost/api/admin/playlists/search?type=product"));
    expect(regularUser.status).toBe(403);
  });
});
