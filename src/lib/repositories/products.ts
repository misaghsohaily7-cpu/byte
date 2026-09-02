import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import { slugifyEn } from "@/lib/repositories/recipes";

/**
 * Admin repository — PRODUCTS (R4b-2).
 * New editorial fields live in dedicated columns (whyChoseFa/En, inStock,
 * sku, imagesJson). `image` remains the primary/cover image.
 */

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
  priceFa: string | null;
  priceEn: string | null;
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
  image: string | null;
  images: string[];
  verticalId: string | null;
  category: string | null;
  inStock: boolean;
  sku: string | null;
  tagSlugs: string[];
  relatedRecipeIds: string[];
  published: boolean;
  isPro: boolean;
  statusFa: string;
  statusEn: string;
  createdAt: string;
  updatedAt: string;
};

export async function listAdminProducts(opts: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminProductListItem[]; total: number }> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(5, opts.pageSize ?? 20));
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
      include: { vertical: { select: { nameFa: true, nameEn: true } } },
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
      priceFa: p.priceFa,
      priceEn: p.priceEn,
      updatedAt: p.updatedAt.toISOString(),
    })),
    total,
  };
}

export async function getAdminProduct(id: string): Promise<AdminProductFull | null> {
  const p = await db.product.findUnique({
    where: { id },
    include: { tags: { select: { slug: true } } },
  });
  if (!p) return null;
  return {
    id: p.id,
    slug: p.slug,
    nameFa: p.nameFa,
    nameEn: p.nameEn,
    blurbFa: p.blurbFa,
    blurbEn: p.blurbEn,
    whyChoseFa: p.whyChoseFa,
    whyChoseEn: p.whyChoseEn,
    priceFa: p.priceFa,
    priceEn: p.priceEn,
    image: p.image,
    images: (p.imagesJson as string[] | null) ?? [],
    verticalId: p.verticalId,
    category: p.category ?? null,
    inStock: p.inStock,
    sku: p.sku,
    tagSlugs: (p.tagSlugs as string[] | null) ?? p.tags.map((t) => t.slug),
    relatedRecipeIds: (p.relatedRecipeIds as string[]) ?? [],
    published: p.published,
    isPro: p.isPro,
    statusFa: p.statusFa,
    statusEn: p.statusEn,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function isProductSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const row = await db.product.findUnique({ where: { slug }, select: { id: true } });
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
  image?: string | null;
  images?: string[];
  verticalId?: string | null;
  category?: string | null;
  inStock?: boolean;
  sku?: string | null;
  tagSlugs?: string[];
  relatedRecipeIds?: string[];
  isPro?: boolean;
};

export async function updateAdminProduct(id: string, data: ProductUpdateData): Promise<boolean> {
  const { images, ...rest } = data;
  const patch: Record<string, unknown> = {
    ...rest,
    // client shape (images) → DB column (imagesJson)
    ...(images !== undefined ? { imagesJson: images } : {}),
  };
  if (typeof patch.slug === "string") {
    const wanted = slugifyEn(patch.slug);
    if (!wanted) delete patch.slug;
    else {
      if (await isProductSlugTaken(wanted, id)) throw new Error("slug_taken");
      patch.slug = wanted;
    }
  }
  if (Object.keys(patch).length === 0) return true;
  try {
    await db.product.update({ where: { id }, data: patch });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new Error("sku_taken");
    throw error;
  }
}

export async function setProductPublish(
  id: string,
  locale: "fa" | "en" | "all",
  action: "publish" | "unpublish",
): Promise<{ published: boolean; statusFa: string; statusEn: string; touched: string[] } | null> {
  const product = await db.product.findUnique({
    where: { id },
    select: { tagSlugs: true, statusFa: true, statusEn: true },
  });
  if (!product) return null;

  let statusFa = product.statusFa;
  let statusEn = product.statusEn;
  if (locale === "fa" || locale === "all") statusFa = action === "publish" ? "published" : "draft";
  if (locale === "en" || locale === "all") statusEn = action === "publish" ? "published" : "draft";
  const published =
    action === "publish" ? true : !(statusFa === "published" || statusEn === "published");

  await db.product.update({ where: { id }, data: { statusFa, statusEn, published } });
  const touched = revalidateContent({ tags: (product.tagSlugs as string[] | null) ?? [] });
  return { published, statusFa, statusEn, touched };
}

export async function deleteAdminProduct(id: string): Promise<boolean> {
  const product = await db.product.findUnique({
    where: { id },
    select: { tagSlugs: true },
  });
  if (!product) return false;
  await db.product.delete({ where: { id } }); // variants cascade
  revalidateContent({ tags: (product.tagSlugs as string[] | null) ?? [] });
  return true;
}
