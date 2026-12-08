import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import { slugifyEn } from "@/lib/repositories/recipes";
import { formatProductPrice, parseTomanPrice } from "@/lib/product-pricing";
import { sanitizeRelatedToolIds } from "@/lib/tools/calculator-registry";

/**
 * Admin repository — PRODUCTS (R4b-2).
 * New editorial fields live in dedicated columns (whyChoseFa/En, inStock,
 * sku, imagesJson). `image` remains the primary/cover image.
 * R5a item 2: relatedRecipeIds is BIDIRECTIONALLY synced with
 * recipe.relatedProductIds (same contract as the article↔recipe precedent).
 */

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

const TX_OPTS = {
  maxWait: 5_000,
  timeout: 10_000,
} as const;

/**
 * Reverse-link maintenance: recipe.relatedProductIds ⊆ mirror of
 * product.relatedRecipeIds. `newSlug` is the product slug written into the
 * recipes' JSON arrays; backlinks carrying any other (stale) slug for THIS
 * product id are scrubbed.
 */
async function syncProductRecipeLinks(
  tx: TxClient,
  newSlug: string,
  recipeSlugs: string[],
  oldSlug?: string,
) {
  const [linkedRecipes, backLinks, variations] = await Promise.all([
    recipeSlugs.length
      ? tx.recipe.findMany({
          where: { slug: { in: recipeSlugs } },
          select: { id: true, relatedProductIds: true },
        })
      : Promise.resolve([] as Array<{ id: string; relatedProductIds: unknown }>),
    // recipes currently pointing back at this product (any slug variant)
    tx.recipe.findMany({
      where: { relatedProductIds: { array_contains: newSlug } },
      select: { id: true, relatedProductIds: true },
    }),
    oldSlug && oldSlug !== newSlug
      ? tx.recipeVariation.findMany({
          where: { relatedProductIds: { array_contains: oldSlug } },
          select: { id: true, relatedProductIds: true },
        })
      : Promise.resolve([] as Array<{ id: string; relatedProductIds: unknown }>),
  ]);
  const linkedIds = new Set(linkedRecipes.map((r) => r.id));

  const updates: Promise<unknown>[] = [];
  for (const recipe of backLinks) {
    const has = (recipe.relatedProductIds as string[] | null) ?? [];
    if (!linkedIds.has(recipe.id)) {
      // link removed on the product side → scrub the recipe's reverse link
      updates.push(
        tx.recipe.update({
          where: { id: recipe.id },
          data: { relatedProductIds: has.filter((s) => s !== newSlug) },
        }),
      );
    }
  }
  for (const recipe of linkedRecipes) {
    const has = (recipe.relatedProductIds as string[] | null) ?? [];
    if (!has.includes(newSlug)) {
      updates.push(
        tx.recipe.update({
          where: { id: recipe.id },
          data: { relatedProductIds: [...has, newSlug] },
        }),
      );
    }
  }
  if (oldSlug && oldSlug !== newSlug) {
    for (const variation of variations) {
      const current = (variation.relatedProductIds as string[] | null) ?? [];
      const next = [...new Set(current.map((slug) => slug === oldSlug ? newSlug : slug))];
      updates.push(tx.recipeVariation.update({ where: { id: variation.id }, data: { relatedProductIds: next } }));
    }
  }
  if (updates.length) await Promise.all(updates);
}

/**
 * Slug rename with NO related-recipes change — carry every recipe's
 * reverse link from the old slug to the new one, in place.
 */
async function renameProductBacklinks(tx: TxClient, oldSlug: string, newSlug: string) {
  const [backLinks, variationBacklinks] = await Promise.all([
    tx.recipe.findMany({
      where: { relatedProductIds: { array_contains: oldSlug } },
      select: { id: true, relatedProductIds: true },
    }),
    tx.recipeVariation.findMany({
      where: { relatedProductIds: { array_contains: oldSlug } },
      select: { id: true, relatedProductIds: true },
    }),
  ]);
  const updates: Promise<unknown>[] = [];
  for (const recipe of backLinks) {
    const has = (recipe.relatedProductIds as string[] | null) ?? [];
    if (has.includes(oldSlug)) {
      updates.push(
        tx.recipe.update({
          where: { id: recipe.id },
          data: {
            relatedProductIds: has.map((s) => (s === oldSlug ? newSlug : s)),
          },
        }),
      );
    }
  }
  for (const variation of variationBacklinks) {
    const current = (variation.relatedProductIds as string[] | null) ?? [];
    const next = [...new Set(current.map((slug) => slug === oldSlug ? newSlug : slug))];
    updates.push(tx.recipeVariation.update({ where: { id: variation.id }, data: { relatedProductIds: next } }));
  }
  if (updates.length) await Promise.all(updates);
}

/**
 * Non-tx variant for the import pipeline — mirrors one freshly imported
 * product's relatedRecipeIds into the recipes' relatedProductIds.
 */
export async function mirrorProductRecipeLinks(productSlug: string, recipeSlugs: string[]) {
  if (recipeSlugs.length === 0) return;
  await db.$transaction(
    async (tx) => syncProductRecipeLinks(tx, productSlug, recipeSlugs),
    TX_OPTS,
  );
}

export type AdminProductListItem = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  verticalId: string | null;
  verticalNameFa: string | null;
  verticalNameEn: string | null;
  statusFa: string;
  statusEn: string;
  published: boolean;
  inStock: boolean;
  stockQuantity: number | null;
  priceFa: string | null;
  priceEn: string | null;
  priceAmountToman: string | null;
  updatedAt: string;
};

export type AdminProductFull = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  blurbFa: string;
  blurbEn: string;
  whyChoseFa: string | null;
  whyChoseEn: string | null;
  priceFa: string | null;
  priceEn: string | null;
  priceAmountToman: string | null;
  image: string | null;
  images: string[];
  verticalId: string | null;
  category: string | null;
  inStock: boolean;
  stockQuantity: number | null;
  reservedQuantity: number;
  sku: string | null;
  tagSlugs: string[];
  relatedRecipeIds: string[];
  relatedToolIds: string[];
  published: boolean;
  isPro: boolean;
  statusFa: string;
  statusEn: string;
  /// U — product SEO.DAT (schema columns exist)
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function listAdminProducts(opts: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminProductListItem[]; total: number }> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(10, opts.pageSize ?? 20));
  const q = opts.q?.trim();
  const where = q
    ? {
        OR: [
          { nameFa: { contains: q, mode: "insensitive" as const } },
          { nameEn: { contains: q, mode: "insensitive" as const } },
          { slug: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};
  const [rows, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        slug: true,
        nameFa: true,
        nameEn: true,
        verticalId: true,
        statusFa: true,
        statusEn: true,
        published: true,
        inStock: true,
        stockQuantity: true,
        priceFa: true,
        priceEn: true,
        priceAmountToman: true,
        updatedAt: true,
        vertical: { select: { nameFa: true, nameEn: true } },
      },
    }),
    db.product.count({ where }),
  ]);
  return {
    items: rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      nameFa: p.nameFa,
      nameEn: p.nameEn,
      verticalId: p.verticalId,
      verticalNameFa: p.vertical?.nameFa ?? null,
      verticalNameEn: p.vertical?.nameEn ?? null,
      statusFa: p.statusFa,
      statusEn: p.statusEn,
      published: p.published,
      inStock: p.inStock,
      stockQuantity: p.stockQuantity,
      priceFa: p.priceFa,
      priceEn: p.priceEn,
      priceAmountToman: p.priceAmountToman?.toString() ?? null,
      updatedAt: p.updatedAt.toISOString(),
    })),
    total,
  };
}

const ADMIN_PRODUCT_INCLUDE = {
  tags: { select: { slug: true } },
} as const;

function mapAdminProductFull(
  p: Prisma.ProductGetPayload<{ include: typeof ADMIN_PRODUCT_INCLUDE }>,
): AdminProductFull {
  return {
    id: p.id,
    slug: p.slug,
    nameFa: p.nameFa,
    nameEn: p.nameEn,
    blurbFa: p.blurbFa,
    blurbEn: p.blurbEn,
    whyChoseFa: p.whyChoseFa,
    whyChoseEn: p.whyChoseEn,
    priceFa: formatProductPrice(p.priceAmountToman, true) ?? p.priceFa,
    priceEn: formatProductPrice(p.priceAmountToman, false) ?? p.priceEn,
    priceAmountToman: p.priceAmountToman?.toString() ?? null,
    image: p.image,
    images: (p.imagesJson as string[] | null) ?? [],
    verticalId: p.verticalId,
    category: p.category ?? null,
    inStock: p.inStock,
    stockQuantity: p.stockQuantity,
    reservedQuantity: p.reservedQuantity,
    sku: p.sku,
    tagSlugs: (p.tagSlugs as string[] | null) ?? p.tags.map((t) => t.slug),
    relatedRecipeIds: (p.relatedRecipeIds as string[]) ?? [],
    relatedToolIds: Array.isArray(p.relatedToolIds) ? (p.relatedToolIds as string[]) : [],
    published: p.published,
    isPro: p.isPro,
    statusFa: p.statusFa,
    statusEn: p.statusEn,
    metaTitleFa: p.metaTitleFa,
    metaTitleEn: p.metaTitleEn,
    metaDescriptionFa: p.metaDescriptionFa,
    metaDescriptionEn: p.metaDescriptionEn,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function getAdminProduct(id: string): Promise<AdminProductFull | null> {
  const p = await db.product.findUnique({
    where: { id },
    include: ADMIN_PRODUCT_INCLUDE,
  });
  return p ? mapAdminProductFull(p) : null;
}

export async function isProductSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const row = await db.product.findUnique({ where: { slug }, select: { id: true } });
  return !!row && row.id !== excludeId;
}

/**
 * Resolve a product by cuid id OR slug — the slug-based B4 editor route
 * (/admin/products/<slug>/edit) uses this; cuid links keep working.
 */
export async function getAdminProductByRef(ref: string): Promise<AdminProductFull | null> {
  const p = await db.product.findFirst({
    where: { OR: [{ id: ref }, { slug: ref }] },
    include: ADMIN_PRODUCT_INCLUDE,
  });
  return p ? mapAdminProductFull(p) : null;
}

/**
 * B4: explicit SKU-uniqueness pre-check for the editor (the tx still has
 * the P2002 → "sku_taken" backstop). excludeId keeps the product's own
 * current SKU non-conflicting.
 */
export async function isProductSkuTaken(sku: string, excludeId?: string): Promise<boolean> {
  const row = await db.product.findUnique({ where: { sku }, select: { id: true } });
  return !!row && row.id !== excludeId;
}

export async function suggestProductSlug(nameEn: string): Promise<string> {
  const base = slugifyEn(nameEn) || "product";
  let candidate = base;
  let n = 2;
  while (await isProductSlugTaken(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

export async function createAdminProduct(input: {
  nameFa: string;
  nameEn: string;
  slug?: string;
  relatedToolIds?: string[];
}): Promise<{ id: string; slug: string }> {
  const slug = input.slug?.trim()
    ? await (async () => {
        const wanted = slugifyEn(input.slug!);
        if (!wanted) return suggestProductSlug(input.nameEn);
        if (await isProductSlugTaken(wanted)) throw new Error("slug_taken");
        return wanted;
      })()
    : await suggestProductSlug(input.nameEn);

  return db.product.create({
    data: {
      slug,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn.trim(),
      blurbFa: "",
      blurbEn: "",
      published: false,
      statusFa: "draft",
      statusEn: "draft",
      inStock: true,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
      relatedToolIds: sanitizeRelatedToolIds(input.relatedToolIds),
    },
    select: { id: true, slug: true },
  });
}

export type ProductUpdateData = {
  nameFa?: string;
  nameEn?: string;
  slug?: string;
  blurbFa?: string;
  blurbEn?: string;
  whyChoseFa?: string | null;
  whyChoseEn?: string | null;
  priceFa?: string | null;
  priceEn?: string | null;
  priceAmountToman?: bigint | null;
  image?: string | null;
  images?: string[];
  verticalId?: string | null;
  category?: string | null;
  inStock?: boolean;
  stockQuantity?: number | null;
  sku?: string | null;
  tagSlugs?: string[];
  relatedRecipeIds?: string[];
  relatedToolIds?: string[];
  isPro?: boolean;
  /// B4 editor: master visibility flag ONLY (mirrors the B1/B2/B3 toggle
  /// scope — per-locale statuses stay owned by the R4b publish engine).
  published?: boolean;
  /// U — product SEO.DAT (schema columns exist; null clears, undefined skips)
  metaTitleFa?: string | null;
  metaTitleEn?: string | null;
  metaDescriptionFa?: string | null;
  metaDescriptionEn?: string | null;
};

export async function updateAdminProduct(id: string, data: ProductUpdateData, actorId?: string): Promise<boolean> {
  const { images, stockQuantity, ...rest } = data;
  const patch: Record<string, unknown> = {
    ...rest,
    // client shape (images) → DB column (imagesJson)
    ...(images !== undefined ? { imagesJson: images } : {}),
    ...(data.relatedToolIds !== undefined
      ? { relatedToolIds: sanitizeRelatedToolIds(data.relatedToolIds) }
      : {}),
  };
  const current = await db.product.findUnique({
    where: { id },
    select: { slug: true },
  });
  if (!current) return false;
  let oldSlug = current.slug;
  if (typeof patch.slug === "string") {
    const wanted = slugifyEn(patch.slug);
    if (!wanted) delete patch.slug;
    else {
      if (await isProductSlugTaken(wanted, id)) throw new Error("slug_taken");
      patch.slug = wanted;
    }
  }
  const newSlug = typeof patch.slug === "string" ? patch.slug : current.slug;
  if (data.priceAmountToman !== undefined) {
    patch.priceAmountToman = data.priceAmountToman;
    patch.priceFa = formatProductPrice(data.priceAmountToman, true) ?? null;
    patch.priceEn = formatProductPrice(data.priceAmountToman, false) ?? null;
  } else if (data.priceFa !== undefined || data.priceEn !== undefined) {
    // Backward-compatible callers may submit the old localized fields. Only
    // an explicit single Toman amount from the Persian field can be adopted.
    const parsedToman = parseTomanPrice(data.priceFa);
    patch.priceAmountToman = parsedToman;
    if (parsedToman !== null) {
      patch.priceFa = formatProductPrice(parsedToman, true);
      patch.priceEn = formatProductPrice(parsedToman, false);
    }
  }
  if (data.tagSlugs) {
    // B4: keep the implicit m2m in sync with the tagSlugs JSON cache in the
    // same UPDATE call — adds new, removes dropped, never deletes Tag rows.
    patch.tags = { set: data.tagSlugs.map((slug) => ({ slug })) };
  }
  if (Object.keys(patch).length === 0 && !data.relatedRecipeIds && stockQuantity === undefined) return true;
  try {
    await db.$transaction(
      async (tx) => {
        const before = actorId && (data.priceAmountToman !== undefined || data.priceFa !== undefined || data.priceEn !== undefined)
          ? await tx.product.findUnique({ where: { id }, select: { priceFa: true, priceEn: true, priceAmountToman: true } })
          : null;
        if (Object.keys(patch).length > 0) {
          await tx.product.update({ where: { id }, data: patch });
        }
        if (stockQuantity !== undefined) {
          const stockUpdate = await tx.product.updateMany({
            where: {
              id,
              reservedQuantity: stockQuantity === null ? 0 : { lte: stockQuantity },
            },
            data: { stockQuantity },
          });
          if (stockUpdate.count !== 1) throw new Error("stock_below_reserved");
        }
        if (actorId && before && (
          data.priceAmountToman !== undefined || data.priceFa !== before.priceFa || data.priceEn !== before.priceEn
        )) {
          await tx.adminAuditEvent.create({ data: {
            actorId,
            action: "product_price_changed",
            entityType: "product",
            entityId: id,
            beforeJson: { priceFa: before.priceFa, priceEn: before.priceEn, priceAmountToman: before.priceAmountToman?.toString() ?? null },
            afterJson: {
              priceFa: patch.priceFa !== undefined ? patch.priceFa : before.priceFa,
              priceEn: patch.priceEn !== undefined ? patch.priceEn : before.priceEn,
              priceAmountToman: patch.priceAmountToman !== undefined
                ? (patch.priceAmountToman as bigint | null)?.toString() ?? null
                : before.priceAmountToman?.toString() ?? null,
            },
          } });
        }
        if (data.relatedRecipeIds) {
          // BIDIRECTIONAL SYNC — mirror onto the recipes' relatedProductIds
          await syncProductRecipeLinks(tx, newSlug, data.relatedRecipeIds, oldSlug);
        } else if (newSlug !== oldSlug) {
          // slug rename with no related change — rewrite old references so the
          // recipes' reverse links never rot (improvement over the article
          // precedent, which leaks stale slugs on rename)
          await renameProductBacklinks(tx, oldSlug, newSlug);
        }
      },
      TX_OPTS,
    );
  } catch (error) {
    // unique-column conflicts surface as user-facing editor errors
    if ((error as { code?: string }).code === "P2002") throw new Error("sku_taken");
    throw error;
  }
  return true;
}

export async function setProductPublish(
  id: string,
  locale: "fa" | "en" | "all",
  action: "publish" | "unpublish",
  actorId?: string,
): Promise<{ published: boolean; statusFa: string; statusEn: string; touched: string[] } | null> {
  const product = await db.product.findUnique({
    where: { id },
    select: { tagSlugs: true, statusFa: true, statusEn: true, published: true },
  });
  if (!product) return null;

  let statusFa = product.statusFa;
  let statusEn = product.statusEn;
  if (locale === "fa" || locale === "all") statusFa = action === "publish" ? "published" : "draft";
  if (locale === "en" || locale === "all") statusEn = action === "publish" ? "published" : "draft";
  const published =
    action === "publish" ? true : !(statusFa === "published" || statusEn === "published");

  await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id }, data: { statusFa, statusEn, published } });
    if (actorId) await tx.adminAuditEvent.create({ data: {
      actorId,
      action: "content_publication_changed",
      entityType: "product",
      entityId: id,
      beforeJson: { published: product.published, statusFa: product.statusFa, statusEn: product.statusEn },
      afterJson: { published, statusFa, statusEn },
    } });
  });
  const touched = revalidateContent({ tags: (product.tagSlugs as string[] | null) ?? [] });
  return { published, statusFa, statusEn, touched };
}

export async function deleteAdminProduct(id: string, actorId?: string): Promise<boolean> {
  const product = await db.product.findUnique({
    where: { id },
    select: { slug: true, tagSlugs: true, nameFa: true, published: true, statusFa: true, statusEn: true, priceFa: true, priceEn: true },
  });
  if (!product) return false;
  await db.$transaction(
    async (tx) => {
      if (actorId) await tx.adminAuditEvent.create({ data: {
        actorId,
        action: "content_deleted",
        entityType: "product",
        entityId: id,
        beforeJson: { slug: product.slug, nameFa: product.nameFa, published: product.published, statusFa: product.statusFa, statusEn: product.statusEn, priceFa: product.priceFa, priceEn: product.priceEn },
        afterJson: { deleted: true },
      } });
      await tx.product.delete({ where: { id } }); // variants cascade
      // scrub the reverse links — no orphan «related product» chips
      const [backLinks, variationBacklinks] = await Promise.all([
        tx.recipe.findMany({
          where: {
            OR: [
              { relatedProductIds: { array_contains: product.slug } },
              { relatedProductIds: { array_contains: id } },
            ],
          },
          select: { id: true, relatedProductIds: true },
        }),
        tx.recipeVariation.findMany({
          where: {
            OR: [
              { relatedProductIds: { array_contains: product.slug } },
              { relatedProductIds: { array_contains: id } },
            ],
          },
          select: { id: true, relatedProductIds: true },
        }),
      ]);
      const updates: Promise<unknown>[] = [];
      for (const recipe of backLinks) {
        const has = (recipe.relatedProductIds as string[] | null) ?? [];
        const next = has.filter((ref) => ref !== product.slug && ref !== id);
        if (next.length !== has.length) {
          updates.push(
            tx.recipe.update({
              where: { id: recipe.id },
              data: { relatedProductIds: next },
            }),
          );
        }
      }
      for (const variation of variationBacklinks) {
        const has = (variation.relatedProductIds as string[] | null) ?? [];
        const next = has.filter((ref) => ref !== product.slug && ref !== id);
        if (next.length !== has.length) {
          updates.push(
            tx.recipeVariation.update({ where: { id: variation.id }, data: { relatedProductIds: next } }),
          );
        }
      }
      if (updates.length) await Promise.all(updates);
    },
    TX_OPTS,
  );
  revalidateContent({ tags: (product.tagSlugs as string[] | null) ?? [] });
  return true;
}
