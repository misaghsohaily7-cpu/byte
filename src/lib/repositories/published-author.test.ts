/**
 * published-author.test.ts (I3) — the public creator recipe query contract:
 * variation-author-scoped AND published AND approved, updatedAt DESC. Prisma is
 * stubbed, so the assertions pin the WHERE clause that stops drafts/other
 * authors from ever reaching the public profile.
 */
import { describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/db", () => ({ db: { recipe: { findMany } } }));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));

import { getPublishedRecipesByAuthor } from "./recipes";

describe("I3 — getPublishedRecipesByAuthor", () => {
  it("15. filters by variation author + published:true + approvalStatus:approved", async () => {
    findMany.mockResolvedValueOnce([]);
    await getPublishedRecipesByAuthor("author-1");
    expect(findMany).toHaveBeenCalledTimes(1);
    const arg = findMany.mock.calls[0][0];
    expect(arg.where).toEqual({
      published: true,
      approvalStatus: "approved",
      variations: { some: { authorId: "author-1", published: true } },
    });
    expect(arg.orderBy).toEqual({ updatedAt: "desc" });
  });

  it("16/17. drafts, awaiting and other authors are excluded by the where clause", async () => {
    findMany.mockResolvedValueOnce([]);
    await getPublishedRecipesByAuthor("author-2");
    const { where } = findMany.mock.calls[0][0];
    expect(where.published).toBe(true); // no drafts
    expect(where.approvalStatus).toBe("approved"); // no awaiting/rejected
    expect(where.variations.some.authorId).toBe("author-2"); // scoped, never other authors
  });

  it("maps rows to the serializable card shape (ISO updatedAt)", async () => {
    findMany.mockResolvedValueOnce([
      {
        id: "r1",
        slug: "nan",
        titleFa: "نان",
        titleEn: "Nan",
        image: "/x.svg",
        verticalId: "cooking",
        updatedAt: new Date("2026-01-02T03:04:05.000Z"),
      },
    ]);
    const out = await getPublishedRecipesByAuthor("author-1");
    expect(out).toEqual([
      {
        id: "r1",
        slug: "nan",
        titleFa: "نان",
        titleEn: "Nan",
        image: "/x.svg",
        verticalId: "cooking",
        updatedAt: "2026-01-02T03:04:05.000Z",
      },
    ]);
  });
});
