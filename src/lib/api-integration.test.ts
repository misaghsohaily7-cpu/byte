/**
 * api-integration.test.ts — Rail 9 pseudo-E2E tests (API-level integration).
 *
 * Pins the three critical admin cycles against the REAL route handlers
 * (zod validation → repository writes → state transitions), no running
 * server needed:
 *   1. Promote   — sandbox ingredient → PATCH worlds → visible, no longer sandbox
 *   2. Bulk edit — three rows → one computed bulk payload each → all land
 *   3. Upload    — valid JPEG round-trip + the magic/size refusal contract
 *
 * Two Next-runtime seams are mocked (auth session + cache revalidation
 * scope) — everything underneath (validation schemas, Prisma writes,
 * cleanup guards) runs FOR REAL against the local Postgres database.
 *
 * Every fixture is namespaced rail9-* and deleted in afterAll.
 */
import { afterAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

import {
  applyBulkOntology,
  bulkPayloadFromResult,
  type BulkOntologyOp,
  type BulkRow,
} from "@/lib/admin/bulk-edit";
import { INGREDIENT_GROUP_VOCAB } from "@/lib/admin/vertical-builders";
import { MAX_UPLOAD_SIZE } from "@/lib/upload/validate";
import { needsMapping } from "@/app/admin/(panel)/ingredients/ingredients-client";
import {
  GET as GET_Ingredients,
  POST as POST_Ingredients,
} from "@/app/api/admin/ingredients/route";
import {
  DELETE as DELETE_Ingredient,
  PATCH as PATCH_Ingredient,
} from "@/app/api/admin/ingredients/[id]/route";
import { POST as POST_Upload } from "@/app/api/admin/upload/route";

/* runtime seams (auth session + revalidate scope) */
vi.mock("@/lib/admin-guard", () => ({
  requirePanel: async () => ({ ok: true, userId: "rail9-admin-id" }),
  requirePanelOrCreator: async () => ({ ok: true, userId: "rail9-admin-id", role: "admin", isCreator: false, creatorOnly: false }),
  requireAdmin: async () => ({ ok: true, userId: "rail9-admin-id" }),
}));

vi.mock("@/lib/revalidate-content", () => ({
  revalidateContent: () => [],
}));

const BASE_URL = "http://localhost:3000";

const FIXTURE_JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(16, 0x00),
]);
const PDF_BYTES = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4
const OVERSIZED_BYTES = Buffer.alloc(MAX_UPLOAD_SIZE + 1, 0x00);

const createdIngredientIds: string[] = [];
const createdDiskUrls: string[] = [];

const jsonRequest = (url: string, method: string, body: unknown): Request =>
  new Request(`${BASE_URL}${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const paramsOf = (id: string) => ({ params: Promise.resolve({ id }) });

const createIngredient = async (name: string): Promise<{ id: string; verticalIds: string[] }> => {
  const res = await POST_Ingredients(
    jsonRequest("/api/admin/ingredients", "POST", {
      nameFa: name,
      nameEn: name,
      type: "other",
      waterFactor: 0,
      unit: "g",
    }),
  );
  expect(res.status).toBe(201);
  const row = (await res.json()) as { id: string; verticalIds: string[] };
  createdIngredientIds.push(row.id);
  return row;
};

const patchIngredientRoute = async (id: string, body: Record<string, unknown>): Promise<Response> =>
  PATCH_Ingredient(jsonRequest(`/api/admin/ingredients/${id}`, "PATCH", body), paramsOf(id));

const listIngredientsAll = async (): Promise<{
  ingredients: {
    id: string;
    nameEn: string;
    verticalIds: string[];
    defaultGroupJson: Record<string, string> | null;
  }[];
}> => (await (await GET_Ingredients()).json()) as Awaited<ReturnType<typeof listIngredientsAll>>;

const deleteIngredientById = async (id: string): Promise<number> =>
  (await DELETE_Ingredient(jsonRequest(`/api/admin/ingredients/${id}`, "DELETE", undefined), paramsOf(id)))
    .status;

const makeFile = (bytes: Uint8Array, name: string, mime: string): File =>
  new File([new Uint8Array(bytes)], name, { type: mime });

const uploadImageBytes = async (name: string, mime: string, bytes: Uint8Array): Promise<Response> => {
  const formData = new FormData();
  formData.append("file", makeFile(bytes, name, mime));
  return POST_Upload(
    new Request(`${BASE_URL}/api/admin/upload`, { method: "POST", body: formData }),
  );
};

const uploadOversizedFile = async (): Promise<Response> => {
  const formData = new FormData();
  formData.append("file", makeFile(OVERSIZED_BYTES, "big.png", "image/png"));
  return POST_Upload(
    new Request(`${BASE_URL}/api/admin/upload`, { method: "POST", body: formData }),
  );
};

const imageUrlToDiskPath = (url: string): string =>
  path.join(process.cwd(), "public", url.replace(/^\//, "").split("?")[0]);

afterAll(async () => {
  /* DB cleanup — remove every rail9 fixture (DELETE is blocked only when in use) */
  for (const id of createdIngredientIds.splice(0)) {
    await deleteIngredientById(id);
  }
  /* disk cleanup — uploaded files */
  for (const url of createdDiskUrls.splice(0)) {
    try {
      fs.unlinkSync(imageUrlToDiskPath(url));
    } catch {
      /* already gone */
    }
  }
});

/* ────────────────────────────────────────────────────────────────────
 * 1. PROMOTE — sandbox row → assigned to a world → visible, q cleared
 * ──────────────────────────────────────────────────────────────────── */
describe("Rail 9 — promote cycle (POST → PATCH ontology → list → DELETE)", () => {
  it("step 1 — POST creates a sandbox row with no world (needsMapping true)", async () => {
    const row = await createIngredient("rail9-promote");
    expect(row.id).toBeTruthy();
    expect(row.verticalIds).toEqual([]);
    expect(needsMapping(row)).toBe(true);
  });

  it("step 2 — PATCH assigns the world + curated group", async () => {
    const id = createdIngredientIds[0];
    expect(id).toBeTruthy();
    const res = await patchIngredientRoute(id, {
      verticalIds: ["pastry"],
      defaultGroupJson: { pastry: "SUGARS" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("step 3 — the row is no longer a sandbox row in the list payload", async () => {
    const { ingredients } = await listIngredientsAll();
    const row = ingredients.find((i) => i.id === createdIngredientIds[0]);
    expect(row).toBeDefined();
    expect(row!.verticalIds).toContain("pastry");
    expect(row!.defaultGroupJson).toEqual({ pastry: "SUGARS" });
    expect(needsMapping(row!)).toBe(false);
  });

  it("step 4 — DELETE removes the promoted row (not in use → 200)", async () => {
    const id = createdIngredientIds[0];
    expect(await deleteIngredientById(id)).toBe(200);
    createdIngredientIds.splice(createdIngredientIds.indexOf(id), 1);
    const { ingredients } = await listIngredientsAll();
    expect(ingredients.find((i) => i.id === id)).toBeUndefined();
  });
});

/* ────────────────────────────────────────────────────────────────────
 * 2. BULK EDIT — three rows, one computed payload each, all land
 * ──────────────────────────────────────────────────────────────────── */
describe("Rail 9 — bulk edit cycle (create 3 → computed bulk payloads → verify → cleanup)", () => {
  /** tag registry facet map for the fixtures (same shape as bulk-edit.test.ts) */
  const GROUP_BY_SLUG = new Map<string, string | null>([
    ["gluten", "allergen"],
    ["milk", "allergen"],
    ["vegan", "dietary"],
    ["gluten-free", "dietary"],
  ]);
  const flankRow = (over: Partial<BulkRow> = {}): BulkRow => ({
    verticalIds: [],
    defaultGroups: {},
    tagSlugs: [],
    ...over,
  });
  const ops: BulkOntologyOp[] = [
    { verticalIds: ["bakery"], groups: { bakery: "FLOURS" } },
    { verticalIds: ["drinks"] },
    { verticalIds: ["pastry"], groups: { pastry: "SUGARS" } },
  ];

  it("step 1 — three sandbox rows exist (rail9-bulk-1/2/3)", async () => {
    await createIngredient("rail9-bulk-1");
    await createIngredient("rail9-bulk-2");
    await createIngredient("rail9-bulk-3");
    expect(createdIngredientIds).toHaveLength(3);
  });

  it("step 2 — bulk ops compute conservative payloads against the real vocabulary", () => {
    const r1 = applyBulkOntology(flankRow(), ops[0], INGREDIENT_GROUP_VOCAB, GROUP_BY_SLUG);
    expect(r1.verticalIds).toEqual(["bakery"]);
    expect(r1.defaultGroupJson).toEqual({ bakery: "FLOURS" });

    const r2 = applyBulkOntology(flankRow(), ops[1], INGREDIENT_GROUP_VOCAB, GROUP_BY_SLUG);
    expect(r2.verticalIds).toEqual(["drinks"]);
    expect(r2.defaultGroupJson).toEqual({});

    const r3 = applyBulkOntology(flankRow(), ops[2], INGREDIENT_GROUP_VOCAB, GROUP_BY_SLUG);
    expect(r3.verticalIds).toEqual(["pastry"]);
    expect(r3.defaultGroupJson).toEqual({ pastry: "SUGARS" });
  });

  it("step 3 — PATCH every computed payload to its row: all land", async () => {
    const bulkIds = createdIngredientIds.slice();
    expect(bulkIds).toHaveLength(3);
    for (let i = 0; i < 3; i++) {
      const payload = bulkPayloadFromResult(
        applyBulkOntology(flankRow(), ops[i], INGREDIENT_GROUP_VOCAB, GROUP_BY_SLUG),
      );
      const res = await patchIngredientRoute(bulkIds[i], payload);
      expect(res.status).toBe(200);
    }
    const { ingredients } = await listIngredientsAll();
    const landed = ingredients.filter((i) => i.nameEn.startsWith("rail9-bulk"));
    expect(landed).toHaveLength(3);
    expect(landed.flatMap((i) => i.verticalIds).sort()).toEqual(["bakery", "drinks", "pastry"]);
  });

  it("step 4 — cleanup: DELETE all three rows", async () => {
    for (const id of createdIngredientIds.splice(0)) {
      expect(await deleteIngredientById(id)).toBe(200);
    }
    expect(createdIngredientIds).toHaveLength(0);
  });
});

/* ────────────────────────────────────────────────────────────────────
 * 3. UPLOAD — magic/size contract refusal + a real round-trip
 * ──────────────────────────────────────────────────────────────────── */
describe("Rail 9 — upload cycle (validate → upload → disk → cleanup)", () => {
  it("refuses a PDF masquerading as .jpg with magic_mismatch", async () => {
    const res = await uploadImageBytes("rail9-fake.jpg", "image/jpeg", PDF_BYTES);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "magic_mismatch" });
  });

  it("refuses an oversized file with too_large (MAX_UPLOAD_SIZE + 1 byte)", async () => {
    const res = await uploadOversizedFile();
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "too_large" });
  });

  it("uploads a real JPEG and writes it under public/uploads", async () => {
    const res = await uploadImageBytes("rail9-real.jpg", "image/jpeg", FIXTURE_JPEG);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string };
    expect(body.url).toMatch(/^\/uploads\//);
    createdDiskUrls.push(body.url);
    expect(fs.existsSync(imageUrlToDiskPath(body.url))).toBe(true);
  });

  it("records the upload for afterAll cleanup (no registry pollution)", () => {
    expect(createdDiskUrls).toHaveLength(1);
  });
});
