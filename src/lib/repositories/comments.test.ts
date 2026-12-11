import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  createComment,
  isSafeCommentPhotoUrl,
  listPublicComments,
  setCommentStatus,
  shouldAutoPublishComment,
} from "@/lib/repositories/comments";

const PREFIX = "rail-p4b-comments-";

let unverifiedUserId = "";
let emailVerifiedUserId = "";
let smsUserId = "";
let cookLogUserId = "";
let editorUserId = "";
let creatorUserId = "";
let partnerUserId = "";
let articleAId = "";
let articleBId = "";

beforeAll(async () => {
  await db.comment.deleteMany({ where: { contentId: { startsWith: PREFIX } } });
  await db.article.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await db.partner.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { email: { startsWith: PREFIX } } });

  const [unverified, emailVerified, smsUser, cookLogUser, editor, creator, partnerOwner] =
    await Promise.all([
      db.user.create({
        data: {
          email: `${PREFIX}unverified@test.byte`,
          name: "Unverified Reader",
          role: "user",
          emailVerifiedAt: null,
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}verified@test.byte`,
          name: "Verified Reader",
          role: "user",
          emailVerifiedAt: new Date(),
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}sms@test.byte`,
          name: "SMS Reader",
          role: "user",
          emailVerifiedAt: null,
          identities: {
            create: {
              provider: "sms",
              providerAccountId: "+989120009988",
            },
          },
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}cooklog@test.byte`,
          name: "Cook Log Reader",
          role: "user",
          emailVerifiedAt: null,
          cookLogs: {
            create: {
              recipeSlug: `${PREFIX}recipe`,
              variationSlug: "classic",
              titleFa: "نان تست",
              titleEn: "Test Bread",
              vertical: "bakery",
            },
          },
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}editor@test.byte`,
          name: "Editor Staff",
          role: "editor",
          emailVerifiedAt: null,
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}creator@test.byte`,
          name: "Creator User",
          role: "user",
          creatorEnabled: true,
          emailVerifiedAt: null,
        },
        select: { id: true },
      }),
      db.user.create({
        data: {
          email: `${PREFIX}partner@test.byte`,
          name: "Partner User",
          role: "user",
          emailVerifiedAt: null,
          partner: {
            create: {
              businessName: "Test Partner Brand",
              slug: `${PREFIX}partner-brand`,
              status: "approved",
            },
          },
        },
        select: { id: true },
      }),
    ]);

  unverifiedUserId = unverified.id;
  emailVerifiedUserId = emailVerified.id;
  smsUserId = smsUser.id;
  cookLogUserId = cookLogUser.id;
  editorUserId = editor.id;
  creatorUserId = creator.id;
  partnerUserId = partnerOwner.id;

  const [a1, a2] = await Promise.all([
    db.article.create({
      data: {
        id: `${PREFIX}article-a`,
        slug: `${PREFIX}article-a`,
        verticalId: "cooking",
        titleFa: "مقاله الف",
        titleEn: "Article A",
        excerptFa: "",
        excerptEn: "",
        bodyFa: [],
        bodyEn: [],
        cover: "",
        publishDate: new Date(),
        relatedRecipeIds: [],
        relatedArticleIds: [],
        relatedProductIds: [],
      },
      select: { id: true },
    }),
    db.article.create({
      data: {
        id: `${PREFIX}article-b`,
        slug: `${PREFIX}article-b`,
        verticalId: "cooking",
        titleFa: "مقاله ب",
        titleEn: "Article B",
        excerptFa: "",
        excerptEn: "",
        bodyFa: [],
        bodyEn: [],
        cover: "",
        publishDate: new Date(),
        relatedRecipeIds: [],
        relatedArticleIds: [],
        relatedProductIds: [],
      },
      select: { id: true },
    }),
  ]);
  articleAId = a1.id;
  articleBId = a2.id;
});

afterAll(async () => {
  await db.comment.deleteMany({ where: { contentId: { startsWith: PREFIX } } });
  await db.article.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await db.partner.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
});

describe("isSafeCommentPhotoUrl", () => {
  it("accepts safe relative upload paths and public HTTPS URLs", () => {
    expect(isSafeCommentPhotoUrl("/uploads/cook-result.webp")).toBe(true);
    expect(isSafeCommentPhotoUrl("https://cdn.example.com/photos/loaf.jpg")).toBe(true);
  });

  it("rejects XSS schemes, HTTP, protocol-relative, and SSRF/private URLs", () => {
    const unsafe = [
      "",
      "   ",
      "javascript:alert(1)",
      "data:image/png;base64,iVBORw0KGgo=",
      "vbscript:msgbox(1)",
      "http://cdn.example.com/photo.jpg",
      "//evil.example.com/photo.jpg",
      "/\\evil.example.com/photo.jpg",
      "https://localhost/photo.jpg",
      "https://127.0.0.1/photo.jpg",
      "https://10.0.0.5/photo.jpg",
      "https://192.168.1.1/photo.jpg",
      "https://169.254.169.254/latest/meta-data/",
      "https://[::1]/photo.jpg",
      "https://redis/photo.jpg",
      "https://user:pass@cdn.example.com/photo.jpg",
      `https://cdn.example.com/${"a".repeat(500)}.jpg`,
    ];
    for (const bad of unsafe) {
      expect(isSafeCommentPhotoUrl(bad), bad).toBe(false);
    }
  });
});

describe("shouldAutoPublishComment (unit)", () => {
  it("returns false for an unverified plain reader", () => {
    expect(
      shouldAutoPublishComment({
        role: "user",
        creatorEnabled: false,
        partnerStatus: null,
        emailVerifiedAt: null,
        hasVerifiedSmsIdentity: false,
        cookLogCount: 0,
      }),
    ).toBe(false);
  });
});

describe("Phase 4B comments repository (live DB)", () => {
  it("auto-publishes for panel, creator, approved partner, email-verified, SMS-verified, and CookLog users while keeping unverified plain users hidden", async () => {
    const cases: Array<{ label: string; authorId: string; expected: "published" | "hidden" }> = [
      { label: "unverified plain user", authorId: unverifiedUserId, expected: "hidden" },
      { label: "email verified user", authorId: emailVerifiedUserId, expected: "published" },
      { label: "SMS verified user", authorId: smsUserId, expected: "published" },
      { label: "CookLog user", authorId: cookLogUserId, expected: "published" },
      { label: "editor panel role", authorId: editorUserId, expected: "published" },
      { label: "creator enabled user", authorId: creatorUserId, expected: "published" },
      { label: "approved partner owner", authorId: partnerUserId, expected: "published" },
    ];

    for (const c of cases) {
      const res = await createComment({
        authorId: c.authorId,
        contentType: "article",
        contentId: articleAId,
        text: `Auto-publish check: ${c.label}`,
      });
      expect(res.ok, c.label).toBe(true);
      if (res.ok) {
        expect(res.status, c.label).toBe(c.expected);
      }
    }
  });

  it("enforces 1-level threading, same content target, published parent, and safe photoUrl", async () => {
    const parent = await createComment({
      authorId: emailVerifiedUserId,
      contentType: "article",
      contentId: articleAId,
      text: "Top-level comment with photo",
      photoUrl: "https://cdn.example.com/bread-crumb.jpg",
    });
    expect(parent.ok).toBe(true);
    if (!parent.ok) return;

    // Reply to published top-level comment succeeds
    const reply = await createComment({
      authorId: smsUserId,
      contentType: "article",
      contentId: articleAId,
      text: "First-level reply",
      parentId: parent.id,
      photoUrl: "/uploads/reply-crumb.jpg",
    });
    expect(reply.ok).toBe(true);
    if (!reply.ok) return;
    expect(reply.status).toBe("published");

    // 2nd-level nested reply is rejected
    const nested = await createComment({
      authorId: smsUserId,
      contentType: "article",
      contentId: articleAId,
      text: "Nested reply should fail",
      parentId: reply.id,
    });
    expect(nested).toEqual({ ok: false, error: "invalid_parent" });

    // Cross-content reply is rejected
    const crossContent = await createComment({
      authorId: smsUserId,
      contentType: "article",
      contentId: articleBId,
      text: "Wrong article",
      parentId: parent.id,
    });
    expect(crossContent).toEqual({ ok: false, error: "invalid_parent" });

    // Reply to hidden comment is rejected
    const hiddenParent = await createComment({
      authorId: unverifiedUserId,
      contentType: "article",
      contentId: articleAId,
      text: "Pending hidden comment",
    });
    expect(hiddenParent.ok).toBe(true);
    if (hiddenParent.ok) {
      expect(hiddenParent.status).toBe("hidden");
      const replyToHidden = await createComment({
        authorId: emailVerifiedUserId,
        contentType: "article",
        contentId: articleAId,
        text: "Cannot reply to hidden",
        parentId: hiddenParent.id,
      });
      expect(replyToHidden).toEqual({ ok: false, error: "invalid_parent" });
    }

    // Unsafe photoUrl is rejected
    const badPhoto = await createComment({
      authorId: emailVerifiedUserId,
      contentType: "article",
      contentId: articleAId,
      text: "Bad photo",
      photoUrl: "javascript:alert(1)",
    });
    expect(badPhoto).toEqual({ ok: false, error: "invalid_photo_url" });

    // listPublicComments returns parentId + photoUrl
    const listed = await listPublicComments("article", articleAId);
    const parentRow = listed.find((c) => c.id === parent.id);
    const replyRow = listed.find((c) => c.id === reply.id);
    expect(parentRow?.parentId).toBeNull();
    expect(parentRow?.photoUrl).toBe("https://cdn.example.com/bread-crumb.jpg");
    expect(replyRow?.parentId).toBe(parent.id);
    expect(replyRow?.photoUrl).toBe("/uploads/reply-crumb.jpg");

    // Admin hiding parent also hides its replies from public list
    await setCommentStatus(parent.id, "hidden");
    const afterHide = await listPublicComments("article", articleAId);
    expect(afterHide.find((c) => c.id === parent.id)).toBeUndefined();
    expect(afterHide.find((c) => c.id === reply.id)).toBeUndefined();
  });
});
