import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { accountCodeFor } from "@/lib/account-identity";
import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import { slugifyEn } from "@/lib/repositories/recipes";
import { assertRecipePublishable } from "@/lib/repositories/recipes";
import { markReferralSuccess } from "@/lib/repositories/referrals";

/**
 * PHASE 3A — B2B partner repository.
 *
 * Moderation model (documented decision):
 *  - Partner-owned products/recipes are created with published=true and
 *    approvalStatus="pending" — public visibility also requires approval,
 *    the partner's approved status, and (for recipes) a published variation
 *    (see the public projection gates in src/data/index.ts).
 *  - Editing an approved item reverts it to "pending" (consistent rule).
 *  - BYTE-owned rows (partnerId = null) default approvalStatus="approved"
 *    → zero behavior change for the editorial catalog.
 */

export type PartnerStatus = "pending" | "approved" | "rejected" | "suspended";
const PARTNER_STATUSES: PartnerStatus[] = ["pending", "approved", "rejected", "suspended"];
export const APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export async function isPartnerSlugTaken(slug: string): Promise<boolean> {
  const row = await db.partner.findUnique({ where: { slug }, select: { id: true } });
  return !!row;
}

export async function suggestPartnerSlug(businessName: string): Promise<string> {
  const base = slugifyEn(businessName) || "partner";
  let candidate = base;
  let n = 2;
  while (await isPartnerSlugTaken(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

export async function getPartnerByUserId(userId: string) {
  return db.partner.findUnique({
    where: { userId },
    include: { verticals: { orderBy: { id: "asc" } } },
  });
}

export async function applyPartner(input: {
  userId: string;
  businessName: string;
  slug?: string;
  bioFa?: string | null;
  bioEn?: string | null;
  storyFa?: string | null;
  storyEn?: string | null;
  website?: string | null;
  instagram?: string | null;
  logoUrl?: string | null;
  verticalIds: string[];
}): Promise<{ id: string; slug: string }> {
  const slug = input.slug?.trim()
    ? await (async () => {
        const wanted = slugifyEn(input.slug!);
        if (!wanted) return suggestPartnerSlug(input.businessName);
        if (await isPartnerSlugTaken(wanted)) throw new Error("slug_taken");
        return wanted;
      })()
    : await suggestPartnerSlug(input.businessName);

  // verticals must exist — the apply form offers the registry, but never
  // trust the client: connect only rows that are really there
  const verticals = await db.vertical.findMany({
    where: { id: { in: input.verticalIds } },
    select: { id: true },
  });

  return db.partner.create({
    data: {
      userId: input.userId,
      businessName: input.businessName.trim(),
      slug,
      bioFa: input.bioFa?.trim() || null,
      bioEn: input.bioEn?.trim() || null,
      storyFa: input.storyFa?.trim() || null,
      storyEn: input.storyEn?.trim() || null,
      website: input.website?.trim() || null,
      instagram: input.instagram?.trim() || null,
      logoUrl: input.logoUrl?.trim() || null,
      status: "pending",
      ...(verticals.length > 0
        ? { verticals: { connect: verticals.map((v) => ({ id: v.id })) } }
        : {}),
    },
    select: { id: true, slug: true },
  });
}

export async function adminCreatePartnerWithAccount(input: {
  name: string;
  email: string;
  username: string;
  password: string;
  businessName: string;
  slug?: string;
  commissionRate?: number;
  bioFa?: string | null;
  bioEn?: string | null;
  website?: string | null;
  instagram?: string | null;
  verticalIds?: string[];
}) {
  const slug = input.slug?.trim()
    ? await (async () => {
        const wanted = slugifyEn(input.slug!);
        if (!wanted) return suggestPartnerSlug(input.businessName);
        if (await isPartnerSlugTaken(wanted)) throw new Error("slug_taken");
        return wanted;
      })()
    : await suggestPartnerSlug(input.businessName);

  const verticalIds = input.verticalIds ?? [];
  const verticals = verticalIds.length > 0
    ? await db.vertical.findMany({ where: { id: { in: verticalIds } }, select: { id: true } })
    : [];
  const passwordHash = await bcrypt.hash(input.password, 10);
  const commissionRate =
    typeof input.commissionRate === "number" && Number.isFinite(input.commissionRate)
      ? Math.min(50, Math.max(0, input.commissionRate))
      : 15;

  const created = await db.$transaction(async (tx) => {
    const userId = randomUUID();
    const partnerId = randomUUID();
    const partnerCode = accountCodeFor({ userId, role: "user", partnerId });

    const user = await tx.user.create({
      data: {
        id: userId,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        username: input.username,
        passwordHash,
        role: "user",
        accountCode: partnerCode,
        isActive: true,
        emailVerifiedAt: new Date(),
      },
      select: { id: true, email: true, name: true },
    });

    return tx.partner.create({
      data: {
        id: partnerId,
        userId: user.id,
        businessName: input.businessName.trim(),
        slug,
        partnerCode,
        bioFa: input.bioFa?.trim() || null,
        bioEn: input.bioEn?.trim() || null,
        website: input.website?.trim() || null,
        instagram: input.instagram?.trim() || null,
        status: "approved",
        statusChangedAt: new Date(),
        commissionRate,
        ...(verticals.length > 0
          ? { verticals: { connect: verticals.map((v) => ({ id: v.id })) } }
          : {}),
      },
      include: {
        user: { select: { email: true, name: true } },
        verticals: { orderBy: { id: "asc" } },
        _count: { select: { products: true, recipes: true } },
      },
    });
  });

  revalidateContent();
  return created;
}

export async function listAdminPartners(status?: string) {
  return db.partner.findMany({
    where: status && status !== "all" ? { status } : undefined,
    include: {
      user: { select: { email: true, name: true } },
      verticals: { orderBy: { id: "asc" } },
      _count: { select: { products: true, recipes: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export async function adminUpdatePartner(
  id: string,
  data: { status?: string; commissionRate?: number; isTrusted?: boolean; reviewNote?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (data.status !== undefined && !PARTNER_STATUSES.includes(data.status as PartnerStatus)) {
    return { ok: false, error: "invalid_status" };
  }
  if (
    data.commissionRate !== undefined &&
    (!Number.isFinite(data.commissionRate) || data.commissionRate < 0 || data.commissionRate > 50)
  ) {
    return { ok: false, error: "invalid_commission" };
  }
  /* H2 — partner review state machine: a REAL status transition stamps
     statusChangedAt and may carry the verdict note (shown on the partner
     status pages). A status-only patch that doesn't change the value is a
     no-op transition (no re-stamp). */
  let statusChanged = false;
  if (data.status !== undefined) {
    const current = await db.partner.findUnique({ where: { id }, select: { status: true } });
    if (!current) return { ok: false, error: "not_found" };
    statusChanged = current.status !== data.status;
  }
  const patch: Record<string, unknown> = {};
  if (data.status !== undefined) {
    patch.status = data.status;
    if (statusChanged) patch.statusChangedAt = new Date();
    if (data.reviewNote !== undefined) patch.reviewNote = data.reviewNote;
  } else if (data.reviewNote !== undefined) {
    patch.reviewNote = data.reviewNote;
  }
  if (data.commissionRate !== undefined) patch.commissionRate = data.commissionRate;
  if (data.isTrusted !== undefined) patch.isTrusted = data.isTrusted;
  if (Object.keys(patch).length === 0) return { ok: false, error: "no_changes" };
  try {
    await db.partner.update({ where: { id }, data: patch });
  } catch {
    return { ok: false, error: "not_found" };
  }
  // partner status drives public visibility of its approved content
  revalidateContent();
  return { ok: true };
}

/* ---------------- partner-owned content ---------------- */

const OWNED_PRODUCT_SELECT = {
  id: true,
  slug: true,
  nameFa: true,
  nameEn: true,
  blurbFa: true,
  blurbEn: true,
  priceFa: true,
  priceEn: true,
  image: true,
  verticalId: true,
  category: true,
  inStock: true,
  sku: true,
  approvalStatus: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listPartnerProducts(partnerId: string) {
  return db.product.findMany({
    where: { partnerId },
    select: OWNED_PRODUCT_SELECT,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export async function listPartnerRecipes(partnerId: string) {
  return db.recipe.findMany({
    where: { partnerId },
    select: {
      id: true,
      slug: true,
      titleFa: true,
      titleEn: true,
      descriptionFa: true,
      descriptionEn: true,
      image: true,
      verticalId: true,
      prepMin: true,
      cookMin: true,
      approvalStatus: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

async function isProductSkuTakenByAnyone(sku: string): Promise<boolean> {
  const row = await db.product.findUnique({ where: { sku }, select: { id: true } });
  return !!row;
}

export async function createPartnerProduct(
  partnerId: string,
  input: {
    nameFa: string;
    nameEn: string;
    slug?: string;
    blurbFa?: string;
    blurbEn?: string;
    priceFa?: string | null;
    priceEn?: string | null;
    image?: string | null;
    verticalId?: string | null;
    category?: string | null;
    inStock?: boolean;
    sku?: string | null;
  },
): Promise<{ ok: true; id: string; slug: string } | { ok: false; error: string }> {
  const wanted = input.slug?.trim() ? slugifyEn(input.slug) : "";
  const slug = wanted || (await suggestPartnerSlug(input.nameEn));
  const [slugExists, skuTaken] = await Promise.all([
    db.product.findUnique({ where: { slug }, select: { id: true } }),
    input.sku ? isProductSkuTakenByAnyone(input.sku) : Promise.resolve(false),
  ]);
  if (slugExists) {
    return { ok: false, error: "slug_taken" };
  }
  if (skuTaken) {
    return { ok: false, error: "sku_taken" };
  }
  const created = await db.product.create({
    data: {
      slug,
      partnerId,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn.trim(),
      blurbFa: input.blurbFa?.trim() || "",
      blurbEn: input.blurbEn?.trim() || "",
      priceFa: input.priceFa?.trim() || null,
      priceEn: input.priceEn?.trim() || null,
      image: input.image?.trim() || null,
      verticalId: input.verticalId?.trim() || null,
      category: input.category?.trim() || null,
      inStock: input.inStock ?? true,
      sku: input.sku?.trim() || null,
      // moderation model: public visibility is approvalStatus-gated
      published: true,
      statusFa: "published",
      statusEn: "published",
      approvalStatus: "pending",
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    select: { id: true, slug: true },
  });
  return { ok: true, id: created.id, slug: created.slug };
}

/** Owner-checked product update — every write reverts the item to pending. */
export async function updatePartnerProduct(
  partnerId: string,
  id: string,
  input: {
    nameFa?: string;
    nameEn?: string;
    blurbFa?: string;
    blurbEn?: string;
    priceFa?: string | null;
    priceEn?: string | null;
    image?: string | null;
    verticalId?: string | null;
    category?: string | null;
    inStock?: boolean;
    sku?: string | null;
  },
): Promise<{ ok: boolean; error?: string }> {
  const [owned, skuClash] = await Promise.all([
    db.product.findFirst({ where: { id, partnerId }, select: { id: true, sku: true } }),
    input.sku !== undefined && input.sku
      ? db.product.findUnique({ where: { sku: input.sku }, select: { id: true } })
      : Promise.resolve(null),
  ]);
  if (!owned) return { ok: false, error: "not_found" };
  if (skuClash && skuClash.id !== id) return { ok: false, error: "sku_taken" };
  const patch: Record<string, unknown> = { approvalStatus: "pending" };
  for (const key of ["nameFa", "nameEn", "blurbFa", "blurbEn"] as const) {
    if (input[key] !== undefined) patch[key] = input[key]!.trim();
  }
  for (const key of ["priceFa", "priceEn", "image", "verticalId", "category", "sku"] as const) {
    if (input[key] !== undefined) patch[key] = input[key] === null ? null : input[key]!.trim() || null;
  }
  if (input.inStock !== undefined) patch.inStock = input.inStock;
  const updated = await db.product.updateMany({ where: { id, partnerId }, data: patch });
  if (!updated.count) return { ok: false, error: "not_found" };
  revalidateContent();
  return { ok: true };
}

export async function deletePartnerProduct(partnerId: string, id: string): Promise<boolean> {
  const deleted = await db.product.deleteMany({ where: { id, partnerId } });
  if (!deleted.count) return false;
  revalidateContent();
  return true;
}

export async function createPartnerRecipe(
  partnerId: string,
  input: {
    titleFa: string;
    titleEn: string;
    slug?: string;
    verticalId: string;
    descriptionFa?: string;
    descriptionEn?: string;
    image?: string | null;
    category?: string | null;
    difficulty?: string;
    prepMin?: number;
    cookMin?: number;
  },
): Promise<{ ok: true; id: string; slug: string } | { ok: false; error: string }> {
  const wanted = input.slug?.trim() ? slugifyEn(input.slug) : "";
  const slug = wanted || (await suggestPartnerSlug(input.titleEn));
  const [slugExists, vertical] = await Promise.all([
    db.recipe.findUnique({ where: { slug }, select: { id: true } }),
    db.vertical.findUnique({ where: { id: input.verticalId }, select: { id: true } }),
  ]);
  if (slugExists) {
    return { ok: false, error: "slug_taken" };
  }
  if (!vertical) return { ok: false, error: "invalid_vertical" };
  const created = await db.recipe.create({
    data: {
      slug,
      partnerId,
      verticalId: input.verticalId,
      titleFa: input.titleFa.trim(),
      titleEn: input.titleEn.trim(),
      descriptionFa: input.descriptionFa?.trim() || "",
      descriptionEn: input.descriptionEn?.trim() || "",
      storyFa: [],
      storyEn: [],
      image: input.image?.trim() || "",
      category: input.category?.trim() || null,
      difficulty: input.difficulty || "easy",
      prepMin: Math.max(0, Math.round(input.prepMin ?? 0)),
      cookMin: Math.max(0, Math.round(input.cookMin ?? 0)),
      // moderation model: public visibility is approvalStatus-gated
      published: true,
      statusFa: "published",
      statusEn: "published",
      approvalStatus: "pending",
      servings: 4,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
    },
    select: { id: true, slug: true },
  });
  return { ok: true, id: created.id, slug: created.slug };
}

export async function updatePartnerRecipe(
  partnerId: string,
  id: string,
  input: {
    titleFa?: string;
    titleEn?: string;
    verticalId?: string;
    descriptionFa?: string;
    descriptionEn?: string;
    image?: string | null;
    category?: string | null;
    difficulty?: string;
    prepMin?: number;
    cookMin?: number;
  },
): Promise<{ ok: boolean; error?: string }> {
  const [owned, vertical] = await Promise.all([
    db.recipe.findFirst({ where: { id, partnerId }, select: { id: true } }),
    input.verticalId !== undefined
      ? db.vertical.findUnique({ where: { id: input.verticalId }, select: { id: true } })
      : Promise.resolve({ id: "" }),
  ]);
  if (!owned) return { ok: false, error: "not_found" };
  if (input.verticalId !== undefined && !vertical) return { ok: false, error: "invalid_vertical" };
  const patch: Record<string, unknown> = { approvalStatus: "pending" };
  for (const key of ["titleFa", "titleEn", "descriptionFa", "descriptionEn"] as const) {
    if (input[key] !== undefined) patch[key] = input[key]!.trim();
  }
  for (const key of ["image", "category"] as const) {
    if (input[key] !== undefined) patch[key] = input[key] === null ? null : input[key]!.trim() || null;
  }
  if (input.verticalId !== undefined) patch.verticalId = input.verticalId;
  if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
  if (input.prepMin !== undefined) patch.prepMin = Math.max(0, Math.round(input.prepMin));
  if (input.cookMin !== undefined) patch.cookMin = Math.max(0, Math.round(input.cookMin));
  const updated = await db.recipe.updateMany({ where: { id, partnerId }, data: patch });
  if (!updated.count) return { ok: false, error: "not_found" };
  revalidateContent();
  return { ok: true };
}

export async function deletePartnerRecipe(partnerId: string, id: string): Promise<boolean> {
  const deleted = await db.recipe.deleteMany({ where: { id, partnerId } });
  if (!deleted.count) return false;
  revalidateContent();
  return true;
}

/* ---------------- admin approval queue ---------------- */

export async function listPendingApprovals(type: "products" | "recipes") {
  if (type === "products") {
    return db.product.findMany({
      where: { approvalStatus: "pending" },
      include: { partner: { select: { businessName: true, slug: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }
  return db.recipe.findMany({
    where: { approvalStatus: "pending" },
    include: { partner: { select: { businessName: true, slug: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

export async function setApprovalStatus(
  type: "products" | "recipes",
  id: string,
  approvalStatus: ApprovalStatus,
): Promise<boolean> {
  try {
    if (type === "products") {
      await db.product.update({ where: { id }, data: { approvalStatus } });
    } else {
      /* Approval and public visibility change together, after checking the
         persisted recipe and its published variations in the same transaction. */
      const updated = await db.$transaction(async (tx) => {
        if (approvalStatus === "approved") await assertRecipePublishable(tx, id);
        return tx.recipe.update({
          where: { id },
          data:
            approvalStatus === "approved"
              ? { approvalStatus, published: true, statusFa: "published", statusEn: "published" }
              : { approvalStatus, published: false, statusFa: "draft", statusEn: "draft" },
          select: { authorId: true },
        });
      });
      /* I7 — a referred creator's FIRST approved recipe marks the referral
         successful (idempotent; no-op when they were not referred). */
      if (approvalStatus === "approved" && updated.authorId) {
        await markReferralSuccess(updated.authorId).catch(() => undefined);
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message === "publish_incomplete") throw error;
    return false;
  }
  revalidateContent();
  return true;
}

/** Pending moderation counts. Partner applications are admin-only. */
export async function getApprovalCounts(options: { includePartners?: boolean } = {}) {
  const [partners, products, recipes] = await Promise.all([
    options.includePartners === false
      ? Promise.resolve(0)
      : db.partner.count({ where: { status: "pending" } }),
    db.product.count({ where: { approvalStatus: "pending" } }),
    db.recipe.count({ where: { approvalStatus: "pending" } }),
  ]);
  return { partners, products, recipes };
}

export async function getPendingPartnerApplicationCount(): Promise<number> {
  return db.partner.count({ where: { status: "pending" } });
}
