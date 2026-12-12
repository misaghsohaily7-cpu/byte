import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { revalidateContent } from "@/lib/revalidate-content";
import { slugifyEn } from "@/lib/repositories/recipes";
import { sanitizeRelatedToolIds } from "@/lib/tools/calculator-registry";
import { parseVideoEmbed, VIDEO_LINE_RE } from "@/lib/video-embeds";
import { getArticleTypeMeta } from "@/lib/article-types";

async function ensureKnownArticleTypeTags(
  slugs: readonly string[],
  client: Pick<typeof db, "tag"> = db,
): Promise<void> {
  const seen = new Set<string>();
  for (const raw of slugs) {
    const slug = raw.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const meta = getArticleTypeMeta(slug);
    if (!meta) continue;
    await client.tag.upsert({
      where: { slug: meta.slug },
      create: {
        slug: meta.slug,
        nameFa: meta.nameFa,
        nameEn: meta.nameEn,
        group: "article-type",
      },
      update: {},
    });
  }
}
import type { ArticleBlock } from "@/data/types";

/**
 * Admin repository — ARTICLES (R4b-2).
 *
 * BODY MODEL (owner-confirmed, honest #3): the editor keeps PARAGRAPH
 * BLOCKS ({ type: "paragraph", text }[]) — extensible for image-blocks in
 * R4c+ — and SERIALIZES to the existing string[] columns (bodyFa/bodyEn)
 * so the PUBLIC mapper and retro template stay untouched. When image
 * blocks land, storage migrates to tagged blocks together with the public
 * mapper upgrade (same phase, by design).
 *
 * BIDIRECTIONAL CONTENT LINKS (owner addition, R4b-2): linking a recipe in
 * an article's related picker ALSO maintains the reverse — the recipe's
 * relatedArticleIds gains/removes this article, so the public recipe page's
 * «مقالات مرتبط» section stays true in BOTH directions.
 */

export type AdminArticleListItem = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  verticalId: string;
  verticalNameFa: string;
  verticalNameEn: string;
  statusFa: string;
  statusEn: string;
  published: boolean;
  publishDate: string;
  updatedAt: string;
};

export type AdminArticleFull = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  bodyFa: ArticleBlock[];
  bodyEn: ArticleBlock[];
  cover: string;
  verticalId: string;
  tagSlugs: string[];
  relatedRecipeIds: string[];
  relatedArticleIds: string[];
  relatedProductIds: string[];
  relatedToolIds: string[];
  publishDate: string;
  published: boolean;
  isPro: boolean;
  accessLevel: "public" | "club" | "pro";
  isSample: boolean;
  statusFa: string;
  statusEn: string;
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  /// T1 — rich content (takeawaysJson arrives as raw Json)
  takeawaysJson: unknown;
  seriesName: string | null;
  seriesPosition: number | null;
  /// C1 — current author linkage (null = unattributed)
  authorId: string | null;
  createdAt: string;
  updatedAt: string;
};

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;

/* ------------------------------------------------------------------ */
/* BODY ⇄ PLAIN TEXT (B2 simple editor)                                */
/*                                                                     */
/* The B2 editor edits bodyFa/bodyEn as PLAIN TEXT (textarea). These   */
/* pure helpers round-trip blocks ⇄ text without loss for paragraph    */
/* blocks. Image blocks round-trip as `![alt_fa](src)` lines — alt_en  */
/* is preserved on read but degrades on re-save via the B2 editor      */
/* (rich-editor scope, later phase).                                   */
/* ------------------------------------------------------------------ */

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

export function articleBlocksToText(blocks: ArticleBlock[]): string {
  return blocks
    .map((b) => {
      if (b.type === "image") return `![${b.alt_fa ?? ""}](${b.src})`;
      if (b.type === "video") return `@video(${b.url})`;
      return b.text;
    })
    .join("\n\n");
}

export function articleTextToBlocks(text: string): ArticleBlock[] {
  return text
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .flatMap((chunk): ArticleBlock[] => {
      const m = IMAGE_LINE.exec(chunk);
      if (m && chunk === m[0]) {
        const src = m[2].trim();
        return src
          ? [{ type: "image", src, ...(m[1] ? { alt_fa: m[1] } : {}) }]
          : [];
      }
      const vm = VIDEO_LINE_RE.exec(chunk);
      if (vm && chunk === vm[0]) {
        const url = vm[1].trim();
        return url ? [{ type: "video", url }] : [];
      }
      return [{ type: "paragraph", text: chunk }];
    });
}

/** Defensive block normalization on read (legacy string[] tolerated). */
function normalizeArticleBlocks(raw: unknown): ArticleBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): ArticleBlock[] => {
    if (typeof entry === "string") {
      return entry.trim() ? [{ type: "paragraph", text: entry }] : [];
    }
    if (entry && typeof entry === "object") {
      const b = entry as Record<string, unknown>;
      if (b.type === "image" && typeof b.src === "string" && b.src.trim()) {
        return [{
          type: "image",
          src: b.src,
          ...(typeof b.alt_fa === "string" ? { alt_fa: b.alt_fa } : {}),
          ...(typeof b.alt_en === "string" ? { alt_en: b.alt_en } : {}),
        }];
      }
      if (b.type === "video" && typeof b.url === "string" && b.url.trim()) {
        return [{
          type: "video",
          url: b.url.trim(),
          ...(typeof b.caption_fa === "string" ? { caption_fa: b.caption_fa } : {}),
          ...(typeof b.caption_en === "string" ? { caption_en: b.caption_en } : {}),
        }];
      }
      if (typeof b.text === "string" && b.text.trim()) {
        return [{ type: "paragraph", text: b.text }];
      }
    }
    return [];
  });
}

/* ------------------------------------------------------------------ */
/* List / read                                                         */
/* ------------------------------------------------------------------ */

export async function listAdminArticles(opts: {
  q?: string;
  verticalId?: string;
  tag?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminArticleListItem[]; total: number }> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(10, opts.pageSize ?? 20));
  const q = opts.q?.trim();
  const tag = opts.tag?.trim();
  const andClauses: Prisma.ArticleWhereInput[] = [];
  if (q) {
    andClauses.push({
      OR: [
        { titleFa: { contains: q, mode: "insensitive" as const } },
        { titleEn: { contains: q, mode: "insensitive" as const } },
        { slug: { contains: q, mode: "insensitive" as const } },
      ],
    });
  }
  if (tag) {
    andClauses.push({
      OR: [
        { tags: { some: { slug: tag } } },
        { tagSlugs: { array_contains: tag } },
      ],
    });
  }
  const where: Prisma.ArticleWhereInput = {
    ...(andClauses.length > 0 ? { AND: andClauses } : {}),
    ...(opts.verticalId ? { verticalId: opts.verticalId } : {}),
  };
  const [rows, total] = await Promise.all([
    db.article.findMany({
      where,
      orderBy: { publishDate: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        verticalId: true,
        statusFa: true,
        statusEn: true,
        published: true,
        publishDate: true,
        updatedAt: true,
        vertical: { select: { nameFa: true, nameEn: true } },
      },
    }),
    db.article.count({ where }),
  ]);
  return {
    items: rows.map((a) => ({
      id: a.id,
      slug: a.slug,
      titleFa: a.titleFa,
      titleEn: a.titleEn,
      verticalId: a.verticalId,
      verticalNameFa: a.vertical.nameFa,
      verticalNameEn: a.vertical.nameEn,
      statusFa: a.statusFa,
      statusEn: a.statusEn,
      published: a.published,
      publishDate: a.publishDate.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    })),
    total,
  };
}

const ADMIN_ARTICLE_INCLUDE = {
  tags: { select: { slug: true } },
  author: { select: { id: true, name: true, slug: true } },
} as const;

function mapAdminArticleFull(
  a: Prisma.ArticleGetPayload<{ include: typeof ADMIN_ARTICLE_INCLUDE }>,
): AdminArticleFull {
  return {
    id: a.id,
    slug: a.slug,
    titleFa: a.titleFa,
    titleEn: a.titleEn,
    excerptFa: a.excerptFa,
    excerptEn: a.excerptEn,
    bodyFa: normalizeArticleBlocks(a.bodyFa),
    bodyEn: normalizeArticleBlocks(a.bodyEn),
    cover: a.cover,
    verticalId: a.verticalId,
    tagSlugs: (a.tagSlugs as string[] | null) ?? a.tags.map((t) => t.slug),
    relatedRecipeIds: (a.relatedRecipeIds as string[]) ?? [],
    relatedArticleIds: (a.relatedArticleIds as string[]) ?? [],
    relatedProductIds: (a.relatedProductIds as string[]) ?? [],
    relatedToolIds: Array.isArray(a.relatedToolIds) ? (a.relatedToolIds as string[]) : [],
    publishDate: a.publishDate.toISOString(),
    published: a.published,
    isPro: a.isPro,
    accessLevel: a.accessLevel === "club" || a.accessLevel === "pro" ? a.accessLevel : "public",
    isSample: a.isSample,
    statusFa: a.statusFa,
    statusEn: a.statusEn,
    metaTitleFa: a.metaTitleFa,
    metaTitleEn: a.metaTitleEn,
    metaDescriptionFa: a.metaDescriptionFa,
    metaDescriptionEn: a.metaDescriptionEn,
    takeawaysJson: a.takeawaysJson ?? null,
    seriesName: a.seriesName,
    seriesPosition: a.seriesPosition,
    authorId: a.authorId,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function getAdminArticle(id: string): Promise<AdminArticleFull | null> {
  const a = await db.article.findUnique({
    where: { id },
    include: ADMIN_ARTICLE_INCLUDE,
  });
  return a ? mapAdminArticleFull(a) : null;
}

export async function isArticleSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const row = await db.article.findUnique({ where: { slug }, select: { id: true } });
  return !!row && row.id !== excludeId;
}

/**
 * Resolve an article by its cuid id OR its slug — the slug-based editor
 * route (/admin/articles/<slug>/edit) uses this; cuid links keep working.
 */
export async function getAdminArticleByRef(ref: string): Promise<AdminArticleFull | null> {
  const a = await db.article.findFirst({
    where: { OR: [{ id: ref }, { slug: ref }] },
    include: ADMIN_ARTICLE_INCLUDE,
  });
  return a ? mapAdminArticleFull(a) : null;
}

export async function suggestArticleSlug(titleEn: string): Promise<string> {
  const base = slugifyEn(titleEn) || "article";
  let candidate = base;
  let n = 2;
  while (await isArticleSlugTaken(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

/* ------------------------------------------------------------------ */
/* Create / update                                                     */
/* ------------------------------------------------------------------ */

export async function createAdminArticle(input: {
  titleFa: string;
  titleEn: string;
  verticalId: string;
  slug?: string;
  tagSlugs?: string[];
  relatedToolIds?: string[];
  articleType?: string;
  isNews?: boolean;
  isVideo?: boolean;
  videoUrl?: string;
}): Promise<{ id: string; slug: string }> {
  const slug = input.slug?.trim()
    ? await (async () => {
        const wanted = slugifyEn(input.slug!);
        if (!wanted) return suggestArticleSlug(input.titleEn);
        if (await isArticleSlugTaken(wanted)) throw new Error("slug_taken");
        return wanted;
      })()
    : await suggestArticleSlug(input.titleEn);

  const normalizedType = input.articleType?.trim() || "";
  const isVideo = Boolean(input.isVideo || normalizedType === "video");

  if (input.isNews) {
    await ensureKnownArticleTypeTags(["news"]);
  }
  if (isVideo) {
    await ensureKnownArticleTypeTags(["video"]);
  }

  const parsedVideo = parseVideoEmbed(input.videoUrl);
  const initialVideoBlocks: ArticleBlock[] = parsedVideo
    ? [{ type: "video", url: parsedVideo.watchUrl }]
    : [];

  const candidateSlugs = [
    ...new Set([
      ...(input.tagSlugs ?? []).map((s) => s.trim()).filter(Boolean),
      ...(normalizedType ? [normalizedType] : []),
      ...(input.isNews ? ["news"] : []),
      ...(isVideo ? ["video"] : []),
    ]),
  ];
  await ensureKnownArticleTypeTags(candidateSlugs);
  const validSlugs =
    candidateSlugs.length > 0
      ? (
          await db.tag.findMany({
            where: { slug: { in: candidateSlugs } },
            select: { slug: true },
          })
        ).map((t) => t.slug)
      : [];

  const a = await db.article.create({
    data: {
      slug,
      titleFa: input.titleFa.trim(),
      titleEn: input.titleEn.trim(),
      excerptFa: "",
      excerptEn: "",
      bodyFa: initialVideoBlocks as unknown as Prisma.InputJsonValue,
      bodyEn: initialVideoBlocks as unknown as Prisma.InputJsonValue,
      cover: parsedVideo?.thumbnailUrl ?? "",
      verticalId: input.verticalId,
      publishDate: new Date(),
      published: false,
      statusFa: "draft",
      statusEn: "draft",
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
      relatedToolIds: sanitizeRelatedToolIds(input.relatedToolIds),
      ...(validSlugs.length > 0
        ? {
            tagSlugs: validSlugs,
            tags: { connect: validSlugs.map((s) => ({ slug: s })) },
          }
        : {}),
    },
    select: { id: true, slug: true },
  });
  return a;
}

export type ArticleUpdateData = {
  titleFa?: string;
  titleEn?: string;
  slug?: string;
  excerptFa?: string;
  excerptEn?: string;
  bodyFa?: ArticleBlock[];
  bodyEn?: ArticleBlock[];
  cover?: string;
  verticalId?: string;
  tagSlugs?: string[];
  relatedRecipeIds?: string[];
  relatedArticleIds?: string[];
  relatedProductIds?: string[];
  relatedToolIds?: string[];
  publishDate?: string; // ISO
  // body arrives as BLOCKS from the editor (paragraph | image)
  isPro?: boolean;
  accessLevel?: "public" | "club" | "pro";
  isSample?: boolean;
  /// C1: author attribution (null clears; validated against an authorable
  /// user by the route layer — invalid ids fall through the FK error path)
  authorId?: string | null;
  /// B2 editor: master visibility flag ONLY (mirrors the B1 toggle scope —
  /// per-locale statuses stay owned by the R4b publish engine).
  published?: boolean;
  metaTitleFa?: string | null;
  metaTitleEn?: string | null;
  metaDescriptionFa?: string | null;
  metaDescriptionEn?: string | null;
  /// T1 — rich content; takeawaysJson null clears (DbNull-mapped below)
  takeawaysJson?: unknown;
  seriesName?: string | null;
  seriesPosition?: number | null;
};

export async function updateAdminArticle(
  id: string,
  data: ArticleUpdateData,
): Promise<boolean> {
  const patch: Record<string, unknown> = { ...data };
  if (data.relatedToolIds !== undefined) {
    patch.relatedToolIds = sanitizeRelatedToolIds(data.relatedToolIds);
  }
  // T1 — nullable Json column: null (clear) → Prisma.DbNull; undefined = not sent
  if (patch.takeawaysJson === null) patch.takeawaysJson = Prisma.DbNull;
  else if (patch.takeawaysJson === undefined) delete patch.takeawaysJson;
  if (typeof patch.slug === "string") {
    const wanted = slugifyEn(patch.slug);
    if (!wanted) delete patch.slug;
    else {
      if (await isArticleSlugTaken(wanted, id)) throw new Error("slug_taken");
      patch.slug = wanted;
    }
  }
  if (typeof patch.publishDate === "string") {
    const d = new Date(patch.publishDate);
    patch.publishDate = Number.isNaN(d.getTime()) ? new Date() : d;
  }

  if (data.tagSlugs) {
    // B2: keep the implicit m2m in sync with the tagSlugs JSON cache in the
    // same UPDATE call — adds new, removes dropped, never deletes Tag rows.
    patch.tags = { set: data.tagSlugs.map((slug) => ({ slug })) };
  }

  await db.$transaction(
    async (tx) => {
      if (data.tagSlugs?.length) {
        await ensureKnownArticleTypeTags(data.tagSlugs, tx);
      }
      if (Object.keys(patch).length > 0) {
        await tx.article.update({ where: { id }, data: patch });
      }
      if (data.relatedRecipeIds) {
        // BIDIRECTIONAL SYNC — mirror onto the recipes' relatedArticleIds
        await syncArticleRecipeLinks(tx, id, data.relatedRecipeIds);
      }
    },
    TX_OPTS,
  );
  return true;
}

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** Reverse-link maintenance: recipe.relatedArticleIds ⊆ mirror of article.relatedRecipeIds. */
async function syncArticleRecipeLinks(tx: TxClient, articleId: string, recipeSlugs: string[]) {
  const article = await tx.article.findUnique({
    where: { id: articleId },
    select: { slug: true },
  });
  if (!article) return;

  const [linkedRecipes, backLinks] = await Promise.all([
    recipeSlugs.length
      ? tx.recipe.findMany({
          where: { slug: { in: recipeSlugs } },
          select: { id: true, relatedArticleIds: true },
        })
      : Promise.resolve([] as Array<{ id: string; relatedArticleIds: unknown }>),
    // recipes currently pointing back at this article
    tx.recipe.findMany({
      where: { relatedArticleIds: { array_contains: article.slug } },
      select: { id: true, relatedArticleIds: true },
    }),
  ]);
  const linkedIds = new Set(linkedRecipes.map((r) => r.id));

  const updates: Promise<unknown>[] = [];
  for (const recipe of backLinks) {
    const has = (recipe.relatedArticleIds as string[] | null) ?? [];
    if (!linkedIds.has(recipe.id)) {
      // link removed on the article side → scrub the recipe's reverse link
      updates.push(
        tx.recipe.update({
          where: { id: recipe.id },
          data: { relatedArticleIds: has.filter((s) => s !== article.slug) },
        }),
      );
    }
  }
  for (const recipe of linkedRecipes) {
    const has = (recipe.relatedArticleIds as string[] | null) ?? [];
    if (!has.includes(article.slug)) {
      updates.push(
        tx.recipe.update({
          where: { id: recipe.id },
          data: { relatedArticleIds: [...has, article.slug] },
        }),
      );
    }
  }
  if (updates.length) await Promise.all(updates);
}

/* ------------------------------------------------------------------ */
/* Publish / delete                                                    */
/* ------------------------------------------------------------------ */

export type PublishOutcome = {
  published: boolean;
  statusFa: string;
  statusEn: string;
  touched: string[];
};

export async function setArticlePublish(
  id: string,
  locale: "fa" | "en" | "all",
  action: "publish" | "unpublish",
  actorId?: string,
): Promise<PublishOutcome | null> {
  const article = await db.article.findUnique({
    where: { id },
    select: { tagSlugs: true, statusFa: true, statusEn: true, published: true },
  });
  if (!article) return null;

  let statusFa = article.statusFa;
  let statusEn = article.statusEn;
  if (locale === "fa" || locale === "all") statusFa = action === "publish" ? "published" : "draft";
  if (locale === "en" || locale === "all") statusEn = action === "publish" ? "published" : "draft";
  const published =
    action === "publish" ? true : !(statusFa === "published" || statusEn === "published");

  await db.$transaction(async (tx) => {
    await tx.article.update({ where: { id }, data: { statusFa, statusEn, published } });
    if (actorId) await tx.adminAuditEvent.create({ data: {
      actorId,
      action: "content_publication_changed",
      entityType: "article",
      entityId: id,
      beforeJson: { published: article.published, statusFa: article.statusFa, statusEn: article.statusEn },
      afterJson: { published, statusFa, statusEn },
    } });
  });
  const touched = revalidateContent({
    tags: (article.tagSlugs as string[] | null) ?? [],
  });
  return { published, statusFa, statusEn, touched };
}

export async function deleteAdminArticle(id: string, actorId?: string): Promise<boolean> {
  const article = await db.article.findUnique({
    where: { id },
    select: { slug: true, tagSlugs: true, titleFa: true, published: true, statusFa: true, statusEn: true },
  });
  if (!article) return false;

  await db.$transaction(
    async (tx) => {
      if (actorId) await tx.adminAuditEvent.create({ data: {
        actorId,
        action: "content_deleted",
        entityType: "article",
        entityId: id,
        beforeJson: { slug: article.slug, titleFa: article.titleFa, published: article.published, statusFa: article.statusFa, statusEn: article.statusEn },
        afterJson: { deleted: true },
      } });
      await tx.article.delete({ where: { id } });
      // scrub reverse links off recipes («مقالات مرتبط» must not ghost)
      const [backLinks, variationBacklinks] = await Promise.all([
        tx.recipe.findMany({
          where: {
            OR: [
              { relatedArticleIds: { array_contains: article.slug } },
              { relatedArticleIds: { array_contains: id } },
            ],
          },
          select: { id: true, relatedArticleIds: true },
        }),
        tx.recipeVariation.findMany({
          where: {
            OR: [
              { relatedArticleIds: { array_contains: article.slug } },
              { relatedArticleIds: { array_contains: id } },
            ],
          },
          select: { id: true, relatedArticleIds: true },
        }),
      ]);
      const updates: Promise<unknown>[] = [];
      for (const recipe of backLinks) {
        const has = (recipe.relatedArticleIds as string[] | null) ?? [];
        const next = has.filter((ref) => ref !== article.slug && ref !== id);
        updates.push(
          tx.recipe.update({
            where: { id: recipe.id },
            data: { relatedArticleIds: next },
          }),
        );
      }
      for (const variation of variationBacklinks) {
        const has = (variation.relatedArticleIds as string[] | null) ?? [];
        const next = has.filter((ref) => ref !== article.slug && ref !== id);
        if (next.length !== has.length) {
          updates.push(
            tx.recipeVariation.update({ where: { id: variation.id }, data: { relatedArticleIds: next } }),
          );
        }
      }
      if (updates.length) await Promise.all(updates);
    },
    TX_OPTS,
  );
  revalidateContent({ tags: (article.tagSlugs as string[] | null) ?? [] });
  return true;
}
