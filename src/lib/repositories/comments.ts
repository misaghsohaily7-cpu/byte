import { db } from "@/lib/db";
import { isPanelRole } from "@/lib/repositories/users";
import { isSafeMediaUrl } from "@/lib/safe-media-url";
import { isSafeOutboundUrlSyntax } from "@/lib/ssrf-syntax";

/**
 * Comments repository (R5a item 4 + Phase 4B threaded photo comments).
 *
 * The ONLY module allowed to touch the Comment table. API routes import
 * from here — never Prisma in components/pages (owner rule: everything
 * through the repository layer).
 *
 * STATUS POLICY (Phase 4B trusted-user auto-publish):
 *   - Published immediately when ANY of the following holds:
 *       • Panel role (admin | editor | legacy staff), creator, or approved partner
 *       • Verified email (`emailVerifiedAt !== null`)
 *       • Verified SMS identity (`UserIdentity.provider === "sms"`)
 *       • At least one CookLog record in the database
 *   - Otherwise lands `"hidden"` in the moderation queue.
 * Moderators can still hide or delete any comment via the admin surface.
 *
 * THREADING POLICY:
 *   - Strict 1-level threading (`parentId` must reference a published top-level
 *     comment on the same `contentType` + `contentId`).
 */

export const MAX_COMMENT_PHOTO_URL_LEN = 500;

/**
 * Validates optional comment photo URLs:
 * - Allows safe site-relative upload paths (`/uploads/...`, no `//` or `/\`)
 * - Allows public `https://` URLs with no embedded credentials, loopback,
 *   private RFC1918/ULA/link-local IPs, metadata hosts, or single-label hosts
 * - Rejects `javascript:`, `data:`, `http://`, and SSRF targets
 */
export function isSafeCommentPhotoUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_COMMENT_PHOTO_URL_LEN) return false;
  if (!isSafeMediaUrl(trimmed)) return false;
  if (trimmed.startsWith("/")) return true;
  return isSafeOutboundUrlSyntax(trimmed);
}

export function shouldAutoPublishComment(author: {
  role: string | null | undefined;
  creatorEnabled?: boolean;
  partnerStatus?: string | null;
  emailVerifiedAt: Date | null;
  hasVerifiedSmsIdentity: boolean;
  cookLogCount: number;
}): boolean {
  if (isPanelRole(author.role)) return true;
  if (author.creatorEnabled || author.role === "influencer") return true;
  if (author.partnerStatus === "approved") return true;
  if (author.emailVerifiedAt !== null) return true;
  if (author.hasVerifiedSmsIdentity) return true;
  if (author.cookLogCount >= 1) return true;
  return false;
}

export const COMMENT_TARGETS = ["article", "variation"] as const;
export type CommentTarget = (typeof COMMENT_TARGETS)[number];

export const COMMENT_STATUSES = ["published", "hidden"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export function isCommentTarget(v: string): v is CommentTarget {
  return (COMMENT_TARGETS as readonly string[]).includes(v);
}

export function isCommentStatus(v: string): v is CommentStatus {
  return (COMMENT_STATUSES as readonly string[]).includes(v);
}

export type PublicCommentRow = {
  id: string;
  text: string;
  createdAt: string;
  authorName: string;
  authorUsername: string | null;
  authorHref: string | null;
  isStaff: boolean;
  parentId: string | null;
  photoUrl: string | null;
};

export type AdminCommentRow = {
  id: string;
  text: string;
  status: CommentStatus;
  createdAt: string;
  authorName: string;
  authorUsername: string | null;
  authorEmail: string;
  authorRole: string;
  contentType: CommentTarget;
  contentId: string;
  parentId: string | null;
  photoUrl: string | null;
  /** best-effort display title of the target content (fa + en) */
  contentTitleFa: string | null;
  contentTitleEn: string | null;
};

export type CommentCounts = { all: number; published: number; hidden: number };

const PUBLIC_AUTHOR_SELECT = { name: true, username: true, role: true } as const;
const ADMIN_AUTHOR_SELECT = { name: true, username: true, email: true, role: true } as const;

/** Published comments for one piece of content — newest first, 1 query. */
export async function listPublicComments(
  contentType: CommentTarget,
  contentId: string,
): Promise<PublicCommentRow[]> {
  const rows = await db.comment.findMany({
    where: {
      contentType,
      contentId,
      status: "published",
      OR: [{ parentId: null }, { parent: { status: "published" } }],
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      text: true,
      createdAt: true,
      parentId: true,
      photoUrl: true,
      user: { select: PUBLIC_AUTHOR_SELECT },
    },
  });
  return rows.map((c) => ({
    id: c.id,
    text: c.text,
    createdAt: c.createdAt.toISOString(),
    authorName: c.user?.name?.trim() || "BYTE",
    authorUsername: c.user?.username ?? null,
    authorHref: c.user?.username ? `/members/${encodeURIComponent(c.user.username)}` : null,
    isStaff: isPanelRole(c.user?.role),
    parentId: c.parentId ?? null,
    photoUrl: c.photoUrl && isSafeCommentPhotoUrl(c.photoUrl) ? c.photoUrl : null,
  }));
}

export type CreateCommentResult =
  | { ok: true; id: string; status: CommentStatus }
  | { ok: false; error: "author_not_found" | "invalid_parent" | "invalid_photo_url" };

/**
 * Create a comment with trusted-user auto-publish, optional 1-level threading
 * (`parentId`), and optional SSRF/XSS-validated `photoUrl`.
 */
export async function createComment(input: {
  authorId: string;
  contentType: CommentTarget;
  contentId: string;
  text: string;
  parentId?: string | null;
  photoUrl?: string | null;
}): Promise<CreateCommentResult> {
  const rawPhoto = input.photoUrl?.trim() ?? "";
  let normalizedPhotoUrl: string | null = null;
  if (rawPhoto) {
    if (!isSafeCommentPhotoUrl(rawPhoto)) {
      return { ok: false, error: "invalid_photo_url" };
    }
    normalizedPhotoUrl = rawPhoto;
  }

  const rawParentId = input.parentId?.trim() ?? "";
  let normalizedParentId: string | null = null;
  if (rawParentId) {
    const parent = await db.comment.findUnique({
      where: { id: rawParentId },
      select: {
        id: true,
        status: true,
        contentType: true,
        contentId: true,
        parentId: true,
      },
    });
    if (
      !parent ||
      parent.status !== "published" ||
      parent.contentType !== input.contentType ||
      parent.contentId !== input.contentId ||
      parent.parentId !== null
    ) {
      return { ok: false, error: "invalid_parent" };
    }
    normalizedParentId = parent.id;
  }

  const author = await db.user.findUnique({
    where: { id: input.authorId },
    select: {
      id: true,
      role: true,
      creatorEnabled: true,
      emailVerifiedAt: true,
      partner: { select: { status: true } },
      identities: { where: { provider: "sms" }, select: { id: true }, take: 1 },
      _count: { select: { cookLogs: true } },
    },
  });
  if (!author) return { ok: false, error: "author_not_found" };

  const status: CommentStatus = shouldAutoPublishComment({
    role: author.role,
    creatorEnabled: author.creatorEnabled,
    partnerStatus: author.partner?.status ?? null,
    emailVerifiedAt: author.emailVerifiedAt,
    hasVerifiedSmsIdentity: author.identities.length > 0,
    cookLogCount: author._count.cookLogs,
  })
    ? "published"
    : "hidden";

  const row = await db.comment.create({
    data: {
      text: input.text,
      authorId: author.id,
      contentType: input.contentType,
      contentId: input.contentId,
      parentId: normalizedParentId,
      photoUrl: normalizedPhotoUrl,
      status,
    },
    select: { id: true, status: true },
  });
  return { ok: true, id: row.id, status: row.status as CommentStatus };
}

/** Pending (hidden) count — the admin-nav badge. 1 aggregate query. */
export async function countHiddenComments(): Promise<number> {
  return db.comment.count({ where: { status: "hidden" } });
}

/** Status totals for the admin filter tabs. 1 groupBy query. */
export async function getCommentCounts(): Promise<CommentCounts> {
  const grouped = await db.comment.groupBy({ by: ["status"], _count: { _all: true } });
  let published = 0;
  let hidden = 0;
  for (const g of grouped) {
    if (g.status === "published") published = g._count._all;
    if (g.status === "hidden") hidden = g._count._all;
  }
  return { all: published + hidden, published, hidden };
}

/**
 * Admin list — newest first, optional status filter, with author identity
 * and the target content's title resolved for display (≤2 extra lookups
 * for the distinct ids on the page; titles are display sugar only).
 */
export async function listAdminComments(options: {
  status?: CommentStatus | "all";
  take?: number;
}): Promise<{ rows: AdminCommentRow[]; counts: CommentCounts }> {
  const take = Math.min(Math.max(options.take ?? 50, 1), 200);
  const where = options.status && options.status !== "all" ? { status: options.status } : {};

  const [rows, counts] = await Promise.all([
    db.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        text: true,
        status: true,
        createdAt: true,
        contentType: true,
        contentId: true,
        parentId: true,
        photoUrl: true,
        user: { select: ADMIN_AUTHOR_SELECT },
      },
    }),
    getCommentCounts(),
  ]);

  const articleIds = [...new Set(rows.filter((r) => r.contentType === "article").map((r) => r.contentId))];
  const variationIds = [...new Set(rows.filter((r) => r.contentType === "variation").map((r) => r.contentId))];

  const [articleRows, variationRows] = await Promise.all([
    articleIds.length
      ? db.article.findMany({
          where: { id: { in: articleIds } },
          select: { id: true, titleFa: true, titleEn: true },
        })
      // H1 — explicit element types: the empty fallback previously inferred
      // `never[]`, collapsing the Map values to `{}` downstream.
      : Promise.resolve([] as Array<{ id: string; titleFa: string; titleEn: string }>),
    variationIds.length
      ? db.recipeVariation.findMany({
          where: { id: { in: variationIds } },
          select: { id: true, nameFa: true, nameEn: true, recipe: { select: { titleFa: true, titleEn: true } } },
        })
      : Promise.resolve(
          [] as Array<{
            id: string;
            nameFa: string;
            nameEn: string;
            recipe: { titleFa: string; titleEn: string };
          }>,
        ),
  ]);

  const articleTitles = new Map(articleRows.map((a) => [a.id, { fa: a.titleFa, en: a.titleEn }]));
  const variationTitles = new Map(
    variationRows.map((v) => [
      v.id,
      { fa: `${v.recipe.titleFa} — ${v.nameFa}`, en: `${v.recipe.titleEn} — ${v.nameEn}` },
    ]),
  );

  return {
    rows: rows.map((c) => {
      const titles = c.contentType === "article" ? articleTitles.get(c.contentId) : variationTitles.get(c.contentId);
      return {
        id: c.id,
        text: c.text,
        status: (isCommentStatus(c.status) ? c.status : "hidden") as CommentStatus,
        createdAt: c.createdAt.toISOString(),
        authorName: c.user?.name?.trim() || "—",
        authorUsername: c.user?.username ?? null,
        authorEmail: c.user?.email ?? "—",
        authorRole: c.user?.role ?? "—",
        contentType: (isCommentTarget(c.contentType) ? c.contentType : "article") as CommentTarget,
        contentId: c.contentId,
        parentId: c.parentId ?? null,
        photoUrl: c.photoUrl && isSafeCommentPhotoUrl(c.photoUrl) ? c.photoUrl : null,
        contentTitleFa: titles?.fa ?? null,
        contentTitleEn: titles?.en ?? null,
      };
    }),
    counts,
  };
}

/** Approve / hide. Returns the row (with target) so the caller can revalidate. */
export async function setCommentStatus(
  id: string,
  status: CommentStatus,
): Promise<{ contentType: string; contentId: string } | null> {
  try {
    const row = await db.comment.update({
      where: { id },
      data: { status },
      select: { contentType: true, contentId: true },
    });
    return row;
  } catch {
    return null; // P2025 — gone
  }
}

export async function deleteAdminComment(id: string): Promise<boolean> {
  try {
    await db.comment.delete({ where: { id } });
    return true;
  } catch {
    return false; // P2025 — already gone
  }
}

/** Target existence check before accepting a comment (1 query). */
export async function commentTargetExists(
  contentType: CommentTarget,
  contentId: string,
): Promise<boolean> {
  if (contentType === "article") {
    return !!(await db.article.findUnique({ where: { id: contentId }, select: { id: true } }));
  }
  return !!(await db.recipeVariation.findUnique({ where: { id: contentId }, select: { id: true } }));
}

/* ------------------------------------------------------------------ */
/* MY_COMMENTS — /api/me/comments (P2 role panels)                     */
/* ------------------------------------------------------------------ */

export type MyCommentRow = {
  id: string;
  /** excerpt — text truncated for the dashboard row */
  excerpt: string;
  status: CommentStatus;
  createdAt: string;
  contentType: CommentTarget;
  /** public URL of the commented piece; null when the target is gone */
  href: string | null;
  titleFa: string | null;
  titleEn: string | null;
};

/**
 * The caller's own comments, newest first (P2 — /me MY_COMMENTS).
 * Target hrefs resolve through slugs: article → /log/{slug}, variation →
 * /recipes/{recipeSlug}/{variationSlug}. Deleted targets drop href only —
 * the comment row itself stays listed with its status (honest history).
 * 1 + 2 queries max (rows, then batch title/href lookups).
 */
export async function listMyComments(userId: string): Promise<MyCommentRow[]> {
  const rows = await db.comment.findMany({
    where: { authorId: userId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      text: true,
      status: true,
      createdAt: true,
      contentType: true,
      contentId: true,
    },
  });
  if (rows.length === 0) return [];

  const articleIds = [...new Set(rows.filter((r) => r.contentType === "article").map((r) => r.contentId))];
  const variationIds = [...new Set(rows.filter((r) => r.contentType === "variation").map((r) => r.contentId))];

  const [articleRows, variationRows] = await Promise.all([
    articleIds.length
      ? db.article.findMany({
          where: { id: { in: articleIds } },
          select: { id: true, slug: true, titleFa: true, titleEn: true },
        })
      : Promise.resolve([] as Array<{ id: string; slug: string; titleFa: string; titleEn: string }>),
    variationIds.length
      ? db.recipeVariation.findMany({
          where: { id: { in: variationIds } },
          select: {
            id: true,
            slug: true,
            nameFa: true,
            nameEn: true,
            recipe: { select: { slug: true, titleFa: true, titleEn: true } },
          },
        })
      : Promise.resolve(
          [] as Array<{
            id: string;
            slug: string;
            nameFa: string;
            nameEn: string;
            recipe: { slug: string; titleFa: string; titleEn: string };
          }>,
        ),
  ]);

  const articles = new Map(articleRows.map((a) => [a.id, a]));
  const variations = new Map(variationRows.map((v) => [v.id, v]));

  return rows.map((c) => {
    const excerpt = c.text.length > 120 ? `${c.text.slice(0, 120).trimEnd()}…` : c.text;
    const base = {
      id: c.id,
      excerpt,
      status: (isCommentStatus(c.status) ? c.status : "hidden") as CommentStatus,
      createdAt: c.createdAt.toISOString(),
      contentType: (isCommentTarget(c.contentType) ? c.contentType : "article") as CommentTarget,
    };
    if (c.contentType === "article") {
      const a = articles.get(c.contentId);
      return {
        ...base,
        href: a ? `/log/${a.slug}` : null,
        titleFa: a?.titleFa ?? null,
        titleEn: a?.titleEn ?? null,
      };
    }
    const v = variations.get(c.contentId);
    return {
      ...base,
      href: v ? `/recipes/${v.recipe.slug}/${v.slug}` : null,
      titleFa: v ? `${v.recipe.titleFa} — ${v.nameFa}` : null,
      titleEn: v ? `${v.recipe.titleEn} — ${v.nameEn}` : null,
    };
  });
}
