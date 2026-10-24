/**
 * api-recipes-patch.test.ts — Rail F1b: pins the autosave vs explicit
 * REVALIDATION split in PATCH /api/admin/recipes/[id].
 *
 * Route-level, handler-direct (same harness as api-integration.test.ts):
 *  - scope:"autosave" (the 15s draft island save) → revalidateRecipeSelf
 *    ONLY — the recipe's own pages; listings keep their ISR fallback.
 *  - absent scope / "full" (explicit save, slug changes) → the legacy
 *    FULL sweep, byte-identical to pre-Rail behavior.
 * Everything DB-flavored is mocked (repository + guard + revalidate
 * spies) — the zod schema and routing logic run for real.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  revalidateContent,
  revalidateRecipeSelf,
} from "@/lib/revalidate-content";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import { updateAdminRecipe } from "@/lib/repositories/recipes";
import { PATCH } from "@/app/api/admin/recipes/[id]/route";

vi.mock("@/lib/admin-guard", () => ({
  requirePanel: vi.fn(async () => ({ ok: true, userId: "rail-f1b-id" })),
  // I2 — the [id] route now gates on recipe authorship; a panel viewer passes.
  requireRecipeAuthor: vi.fn(async () => ({ ok: true, userId: "rail-f1b-id", role: "editor", isCreator: false, creatorOnly: false })),
}));

vi.mock("@/lib/revalidate-content", () => ({
  revalidateContent: vi.fn(() => ["swept"]),
  revalidateRecipeSelf: vi.fn(() => ["self"]),
}));

vi.mock("@/lib/repositories/recipes", () => ({
  deleteAdminRecipe: vi.fn(),
  getAdminRecipe: vi.fn(),
  updateAdminRecipe: vi.fn(async () => undefined),
}));

const patched = (
  body: Record<string, unknown>,
  id = "rc-1",
): Promise<Response> =>
  PATCH(
    new Request(`http://localhost:3000/api/admin/recipes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  vi.mocked(requireRecipeAuthor).mockResolvedValue({ ok: true, userId: "rail-f1b-id", role: "editor", isCreator: false, creatorOnly: false });
  vi.mocked(revalidateContent).mockClear();
  vi.mocked(revalidateRecipeSelf).mockClear();
  vi.mocked(updateAdminRecipe).mockClear();
});

describe("Rail F1b — PATCH /api/admin/recipes/[id] revalidation scoping", () => {
  it("scope=autosave → targeted self-sweep only, NOTHING full-swept", async () => {
    const res = await patched({
      scope: "autosave",
      base: { slug: "naan-e-barbari" },
      variations: [{ id: "v1", slug: "classic" }, { id: "v2", slug: "rogni" }],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(revalidateRecipeSelf).toHaveBeenCalledTimes(1);
    expect(revalidateRecipeSelf).toHaveBeenCalledWith("naan-e-barbari", [
      "classic",
      "rogni",
    ]);
    expect(revalidateContent).not.toHaveBeenCalled();
  });

  it("autosave with NO slugs in the payload still self-sweeps safely", async () => {
    const res = await patched({ scope: "autosave" });
    expect(res.status).toBe(200);
    expect(revalidateRecipeSelf).toHaveBeenCalledWith("", []);
    expect(revalidateContent).not.toHaveBeenCalled();
  });

  it("no scope (explicit save / legacy caller) → the legacy FULL sweep", async () => {
    const res = await patched({
      base: { titleFa: "عنوان", titleEn: "Renamed" },
    });
    expect(res.status).toBe(200);
    expect(revalidateContent).toHaveBeenCalledTimes(1);
    expect(revalidateRecipeSelf).not.toHaveBeenCalled();
  });

  it("scope=full → explicitly the full sweep (unchanged)", async () => {
    const res = await patched({ scope: "full", seo: { metaTitleEn: "T" } });
    expect(res.status).toBe(200);
    expect(revalidateContent).toHaveBeenCalledTimes(1);
    expect(revalidateRecipeSelf).not.toHaveBeenCalled();
  });

  it("influencers cannot set authorship or moderation fields; accepted edits request reapproval", async () => {
    vi.mocked(requireRecipeAuthor).mockResolvedValue({ ok: true, userId: "creator-1", role: "user", isCreator: true, creatorOnly: true });
    const res = await patched({
      base: { titleFa: "عنوان", titleEn: "Title", authorId: "victim", featured: true, isPro: true },
      variations: [{ id: "v1", published: true, isPro: true, steps: [{ text_fa: "روش", text_en: "Method" }] }],
    });
    expect(res.status).toBe(200);
    const [, update] = vi.mocked(updateAdminRecipe).mock.calls[0];
    expect(update.reapproveOnEdit).toBe(true);
    expect(update.base).not.toHaveProperty("authorId");
    expect(update.base).not.toHaveProperty("featured");
    expect(update.base).not.toHaveProperty("isPro");
    expect(update.variations?.[0]).not.toHaveProperty("published");
    expect(update.variations?.[0]).not.toHaveProperty("isPro");
  });

  it("an unrelated variation id fails the whole PATCH with 404", async () => {
    vi.mocked(updateAdminRecipe).mockRejectedValueOnce(new Error("foreign_variation"));
    const res = await patched({ variations: [{ id: "owned-by-another-recipe", nameEn: "changed" }] });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("an unknown scope value is rejected like any other bad input (400)", async () => {
    const res = await patched({ scope: "storm" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_input" });
    expect(updateAdminRecipe).not.toHaveBeenCalled();
    expect(revalidateContent).not.toHaveBeenCalled();
    expect(revalidateRecipeSelf).not.toHaveBeenCalled();
  });
});
