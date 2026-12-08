/**
 * route.test.ts (I4) — the public /api/analytics/track beacon against the
 * live DB: valid insert, validation, referrer parsing, rate limiting.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { POST } from "./route";

const CREATOR_EMAIL = "rail-i4-creator@test.byte";
const previousTrustedHops = process.env.BYTE_TRUSTED_PROXY_HOPS;
let creatorId = "";
let recipeId = "";

const req = (body: unknown, ip: string) =>
  new Request("http://localhost/api/analytics/track", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  process.env.BYTE_TRUSTED_PROXY_HOPS = "2";
  await db.pageView.deleteMany({ where: { entityId: { startsWith: "rail-i4" } } });
  await db.user.deleteMany({ where: { email: CREATOR_EMAIL } });
  await db.recipe.deleteMany({ where: { slug: "rail-i4-recipe" } });
  const u = await db.user.create({
    data: { email: CREATOR_EMAIL, name: "Rail I4", role: "user", creatorEnabled: true, instagramHandle: "rail_i4" },
    select: { id: true },
  });
  creatorId = u.id;
  const r = await db.recipe.create({
    data: {
      slug: "rail-i4-recipe",
      verticalId: "cooking",
      titleFa: "ر۴",
      titleEn: "Rail I4",
      descriptionFa: "",
      descriptionEn: "",
      storyFa: [],
      storyEn: [],
      image: "",
      difficulty: "easy",
      prepMin: 0,
      cookMin: 0,
      authorId: creatorId,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    select: { id: true },
  });
  recipeId = r.id;
});

afterAll(async () => {
  await db.pageView.deleteMany({ where: { entityId: { in: [creatorId, recipeId] } } });
  await db.recipe.deleteMany({ where: { slug: "rail-i4-recipe" } });
  await db.user.deleteMany({ where: { email: CREATOR_EMAIL } });
  if (previousTrustedHops === undefined) delete process.env.BYTE_TRUSTED_PROXY_HOPS;
  else process.env.BYTE_TRUSTED_PROXY_HOPS = previousTrustedHops;
});

describe("I4 — POST /api/analytics/track", () => {
  it("4. creates a PageView row and returns 204", async () => {
    const before = await db.pageView.count({ where: { entityId: creatorId } });
    const res = await POST(req({ entityType: "creator", entityId: creatorId }, "11.1.1.1"));
    expect(res.status).toBe(204);
    const after = await db.pageView.count({ where: { entityId: creatorId } });
    expect(after).toBe(before + 1);
    const row = await db.pageView.findFirst({ where: { entityId: creatorId }, orderBy: { createdAt: "desc" } });
    expect(row?.entityType).toBe("creator");
  });

  it("6. rejects an invalid entityType with 400", async () => {
    const res = await POST(req({ entityType: "comment", entityId: creatorId }, "11.1.1.2"));
    expect(res.status).toBe(400);
  });

  it("7. rejects a non-existent entityId with 404", async () => {
    const res = await POST(req({ entityType: "recipe", entityId: "nope-does-not-exist" }, "11.1.1.3"));
    expect(res.status).toBe(404);
    const articleRes = await POST(req({ entityType: "article", entityId: "nope-does-not-exist" }, "11.1.1.3"));
    expect(articleRes.status).toBe(404);
  });

  it("8. a creator entity that is not an influencer is rejected (404)", async () => {
    const plain = await db.user.create({
      data: { email: "rail-i4-plain@test.byte", role: "user" },
      select: { id: true },
    });
    try {
      const res = await POST(req({ entityType: "creator", entityId: plain.id }, "11.1.1.4"));
      expect(res.status).toBe(404);
    } finally {
      await db.user.delete({ where: { id: plain.id } });
    }
  });

  it("parses the referrer to a top-level domain", async () => {
    const res = await POST(
      req({ entityType: "recipe", entityId: recipeId, referrer: "https://www.instagram.com/p/xyz" }, "11.1.1.5"),
    );
    expect(res.status).toBe(204);
    const row = await db.pageView.findFirst({ where: { entityId: recipeId }, orderBy: { createdAt: "desc" } });
    expect(row?.referrer).toBe("instagram.com");
  });

  it("5. rate-limits a single IP after 100 requests/minute", async () => {
    const ip = "203.0.113.77";
    // First request proves a valid beacon succeeds; the remaining 99 hit the
    // real pre-body IP rate limiter without 200 sequential remote DB roundtrips.
    const first = await POST(req({ entityType: "creator", entityId: creatorId }, ip));
    expect(first.status).toBe(204);
    for (let i = 1; i < 100; i++) {
      const res = await POST(req({ entityType: "comment", entityId: creatorId }, ip));
      expect(res.status).toBe(400);
    }
    const limited = await POST(req({ entityType: "creator", entityId: creatorId }, ip));
    expect(limited.status).toBe(429);
  });
});
