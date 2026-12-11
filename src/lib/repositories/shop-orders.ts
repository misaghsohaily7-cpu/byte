import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { getClubExperience } from "@/lib/club-experience";
import { applySafeDiscountsToman, MIN_PAYABLE_TOMAN, type CouponRecord } from "@/lib/coupons";
import { db } from "@/lib/db";
import { resolveViewer } from "@/lib/membership";
import { tryIncrementCouponRedemption, validateCouponForCheckout } from "@/lib/repositories/coupons";
import { findActiveSubscription } from "@/lib/repositories/payments";
import { snapshotShopOrder, type ShopOrderLineCandidate } from "@/lib/shop-order";
import {
  computePartnerCommission,
  quoteShopShipping,
  SHOP_SHIPPING_METHODS,
  type ShopShippingInput,
} from "@/lib/shop-shipping";

const INVENTORY_RESERVATION_MS = 15 * 60 * 1000;
const MAX_EXPIRY_BATCH = 100;
const MAX_GATEWAY_AMOUNT_TOMAN = BigInt(2_000_000_000);
const SHIPPING_SETTING_KEYS = [
  "shop_shipping_pishtaz_toman",
  "shop_shipping_free_over_toman",
] as const;

export class ShopOrderDraftError extends Error {
  constructor(
    readonly code:
      | "item_unavailable"
      | "price_review_required"
      | "invalid_order"
      | "stock_unavailable"
      | "invalid_coupon",
    readonly reason?: string,
  ) {
    super(code);
    this.name = "ShopOrderDraftError";
  }
}

export interface ShopOrderPricingBreakdown {
  originalSubtotalToman: string;
  isClubMember: boolean;
  clubDiscountPct: number;
  clubDiscountToman: string;
  clubFreeShippingToman: string | null;
  couponCode: string | null;
  couponDiscountToman: string;
  totalDiscountToman: string;
  discountedSubtotalToman: string;
}

interface PreloadedClubPerks {
  isClubMember: boolean;
  shopDiscountPct: number;
  clubFreeShippingToman: bigint | null;
}

async function preloadClubShopPerks(userId: string): Promise<PreloadedClubPerks> {
  const subscription = await findActiveSubscription(userId);
  const accessLevel = subscription?.plan?.accessLevel;
  const isClubMember = accessLevel === "club" || accessLevel === "pro";
  if (!isClubMember) {
    return { isClubMember: false, shopDiscountPct: 0, clubFreeShippingToman: null };
  }
  const experience = await getClubExperience();
  const shopDiscountPct = Math.max(0, Math.min(50, Math.floor(experience.perks.shopDiscountPct ?? 0)));
  const clubFreeShippingToman =
    experience.perks.clubFreeShippingToman > 0
      ? BigInt(Math.floor(experience.perks.clubFreeShippingToman))
      : null;
  return { isClubMember: true, shopDiscountPct, clubFreeShippingToman };
}

async function resolveShopOrderDiscounts(input: {
  perks: PreloadedClubPerks;
  subtotalAmountToman: bigint;
  couponCode?: string | null;
}): Promise<{
  breakdown: ShopOrderPricingBreakdown;
  clubFreeShippingToman: bigint | null;
  discountedSubtotalToman: bigint;
  validatedCoupon: CouponRecord | null;
}> {
  const { perks, subtotalAmountToman } = input;
  const rawClubDiscountToman =
    perks.isClubMember && perks.shopDiscountPct > 0
      ? (subtotalAmountToman * BigInt(perks.shopDiscountPct)) / BigInt(100)
      : BigInt(0);

  let validatedCoupon: CouponRecord | null = null;
  let rawCouponDiscountToman = BigInt(0);
  const trimmedCode = input.couponCode?.trim() || "";
  if (trimmedCode) {
    const check = await validateCouponForCheckout({
      code: trimmedCode,
      scope: "shop",
      subtotalToman: subtotalAmountToman,
    });
    if (!check.valid || !check.coupon) {
      throw new ShopOrderDraftError("invalid_coupon", check.reason);
    }
    validatedCoupon = check.coupon;
    rawCouponDiscountToman = check.discountToman;
  }

  const applied = applySafeDiscountsToman(
    subtotalAmountToman,
    rawClubDiscountToman,
    rawCouponDiscountToman,
  );

  return {
    validatedCoupon,
    clubFreeShippingToman: perks.clubFreeShippingToman,
    discountedSubtotalToman: applied.discountedSubtotalToman,
    breakdown: {
      originalSubtotalToman: subtotalAmountToman.toString(),
      isClubMember: perks.isClubMember,
      clubDiscountPct: perks.shopDiscountPct,
      clubDiscountToman: applied.appliedClubDiscountToman.toString(),
      clubFreeShippingToman: perks.clubFreeShippingToman?.toString() ?? null,
      couponCode: validatedCoupon?.code ?? null,
      couponDiscountToman: applied.appliedCouponDiscountToman.toString(),
      totalDiscountToman: applied.totalDiscountToman.toString(),
      discountedSubtotalToman: applied.discountedSubtotalToman.toString(),
    },
  };
}

function buildDiscountDeliveryNote(
  userNote: string | undefined,
  breakdown: ShopOrderPricingBreakdown,
): string | null {
  const tags: string[] = [];
  if (BigInt(breakdown.clubDiscountToman) > BigInt(0)) {
    tags.push(`[Club -${breakdown.clubDiscountPct}%: -${breakdown.clubDiscountToman} T]`);
  }
  if (breakdown.couponCode && BigInt(breakdown.couponDiscountToman) > BigInt(0)) {
    tags.push(`[Coupon ${breakdown.couponCode}: -${breakdown.couponDiscountToman} T]`);
  }
  const cleanUserNote = userNote?.trim() || "";
  const combined = [cleanUserNote, ...tags].filter(Boolean).join(" | ");
  return combined ? combined.slice(0, 500) : null;
}

/** Expire a bounded batch of abandoned holds and return their quantities once. */
export async function releaseExpiredShopInventoryReservations(
  now = new Date(),
  requestedBatchSize = MAX_EXPIRY_BATCH,
) {
  const take = Math.max(1, Math.min(MAX_EXPIRY_BATCH, Math.floor(requestedBatchSize)));
  return db.$transaction(async (tx) => {
    const expired = await tx.shopInventoryReservation.findMany({
      where: { status: "ACTIVE", expiresAt: { lte: now } },
      orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
      take,
      include: {
        items: {
          select: {
            target: true,
            quantity: true,
            productId: true,
            variantId: true,
            orderItem: { select: { productId: true, variantId: true } },
          },
        },
      },
    });

    let released = 0;
    let releasedUnits = 0;
    let missingTargets = 0;
    for (const reservation of expired) {
      const claimed = await tx.shopInventoryReservation.updateMany({
        where: { id: reservation.id, status: "ACTIVE", expiresAt: { lte: now } },
        data: { status: "EXPIRED" },
      });
      if (claimed.count !== 1) continue;

      const items = [...reservation.items].sort((a, b) => {
        const aKey = a.target === "PRODUCT"
          ? `P:${a.productId ?? a.orderItem.productId ?? ""}`
          : `V:${a.variantId ?? a.orderItem.variantId ?? ""}`;
        const bKey = b.target === "PRODUCT"
          ? `P:${b.productId ?? b.orderItem.productId ?? ""}`
          : `V:${b.variantId ?? b.orderItem.variantId ?? ""}`;
        return aKey.localeCompare(bKey);
      });

      for (const item of items) {
        const productId = item.productId ?? item.orderItem.productId;
        const variantId = item.variantId ?? item.orderItem.variantId;
        let changed = 0;
        if (item.target === "PRODUCT" && productId) {
          changed = (await tx.product.updateMany({
            where: { id: productId, reservedQuantity: { gte: item.quantity } },
            data: { reservedQuantity: { decrement: item.quantity } },
          })).count;
        } else if (item.target === "VARIANT" && variantId) {
          changed = (await tx.productVariant.updateMany({
            where: { id: variantId, reservedQuantity: { gte: item.quantity } },
            data: { reservedQuantity: { decrement: item.quantity } },
          })).count;
        }
        if (changed !== 1) {
          // Deleted catalog rows have already lost their inventory counter;
          // otherwise a missing counter is an invariant failure and rolls back.
          const targetStillExists = item.target === "PRODUCT"
            ? productId ? await tx.product.findUnique({ where: { id: productId }, select: { id: true } }) : null
            : variantId ? await tx.productVariant.findUnique({ where: { id: variantId }, select: { id: true } }) : null;
          if (targetStillExists) throw new Error("inventory_reservation_counter_mismatch");
          missingTargets += 1;
          continue;
        }
        releasedUnits += item.quantity;
      }
      released += 1;
    }
    return { selected: expired.length, released, releasedUnits, missingTargets };
  }, { maxWait: 5_000, timeout: 10_000 });
}

/**
 * Create a private, non-payable draft from live catalog data. Client prices
 * are never accepted. Shipping and payable total intentionally remain null
 * until the store policy/quote is implemented in BW-053.
 */
export async function createShopOrderDraft(
  userId: string,
  requestedItems: Array<{ productId: string; variantId?: string; quantity: number }>,
  options?: { couponCode?: string | null },
) {
  const [viewer, perks] = await Promise.all([
    resolveViewer(),
    preloadClubShopPerks(userId),
  ]);
  const allowedPaid = viewer.userId === userId && viewer.accessLevel !== "public";
  const productIds = [...new Set(requestedItems.map((item) => item.productId))];
  const variantIds = [...new Set(requestedItems.flatMap((item) => item.variantId ? [item.variantId] : []))];

  // Expired holds are also drained opportunistically when someone retries
  // an order, so a scheduler outage can delay availability but cannot create
  // a permanent hold or permit overselling.
  await releaseExpiredShopInventoryReservations();

  return db.$transaction(async (tx) => {
    // Serialize drafts on the catalog rows. Shared locks would deadlock when
    // two drafts both tried to upgrade them for an inventory reservation.
    // A row lock still keeps admin price/stock edits out until the snapshot
    // and reservation are committed.
    for (const productId of [...productIds].sort()) {
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
    }
    for (const variantId of [...variantIds].sort()) {
      await tx.$queryRaw`SELECT "id" FROM "ProductVariant" WHERE "id" = ${variantId} FOR UPDATE`;
    }

    const products = await tx.product.findMany({
      where: {
        id: { in: productIds },
        published: true,
        ...(allowedPaid ? {} : { isPro: false }),
        inStock: true,
        statusFa: "published",
        statusEn: "published",
        approvalStatus: "approved",
      },
      select: {
        id: true,
        slug: true,
        nameFa: true,
        nameEn: true,
        sku: true,
        priceAmountToman: true,
        stockQuantity: true,
        reservedQuantity: true,
        variants: {
          where: {
            id: { in: variantIds.length ? variantIds : ["__no_variant_requested__"] },
            published: true,
            ...(allowedPaid ? {} : { isPro: false }),
            statusFa: "published",
            statusEn: "published",
          },
          select: {
            id: true,
            productId: true,
            nameFa: true,
            nameEn: true,
            sku: true,
            priceAmountToman: true,
            stockQuantity: true,
            reservedQuantity: true,
          },
        },
      },
    });

    const byId = new Map(products.map((product) => [product.id, product]));
    if (products.length !== productIds.length) throw new ShopOrderDraftError("item_unavailable");

    const candidates = requestedItems.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new ShopOrderDraftError("item_unavailable");
      const variant = item.variantId
        ? product.variants.find((candidate) => candidate.id === item.variantId && candidate.productId === product.id)
        : undefined;
      if (item.variantId && !variant) throw new ShopOrderDraftError("item_unavailable");

      const price = variant ? variant.priceAmountToman : product.priceAmountToman;
      if (price == null || price <= BigInt(0)) throw new ShopOrderDraftError("price_review_required");
      return {
        productId: product.id,
        variantId: variant?.id ?? null,
        productSlug: product.slug,
        productNameFa: product.nameFa,
        productNameEn: product.nameEn,
        productSku: product.sku,
        variantNameFa: variant?.nameFa ?? null,
        variantNameEn: variant?.nameEn ?? null,
        variantSku: variant?.sku ?? null,
        unitPriceAmountToman: price,
        quantity: item.quantity,
      };
    });

    // When the request continues from the saved account cart, require its
    // server-recorded price snapshot to match the locked catalog price. A
    // guest/local or client-submitted amount is never treated as confirmation.
    const cart = await tx.shopCart.findUnique({
      where: { userId },
      select: { items: { select: { productId: true, quantity: true, unitPriceSnapshotToman: true } } },
    });
    if (cart) {
      const cartLines = new Map(cart.items.map((item) => [item.productId, item]));
      for (const candidate of candidates) {
        const cartLine = cartLines.get(candidate.productId);
        if (!cartLine) continue;
        const parentProduct = byId.get(candidate.productId);
        const matchesLine =
          cartLine.unitPriceSnapshotToman != null &&
          (cartLine.unitPriceSnapshotToman === candidate.unitPriceAmountToman ||
            (candidate.variantId != null &&
              parentProduct?.priceAmountToman != null &&
              cartLine.unitPriceSnapshotToman === parentProduct.priceAmountToman));
        if (!matchesLine) {
          throw new ShopOrderDraftError("price_review_required");
        }
      }
    }

    const result = snapshotShopOrder(candidates);
    if (!result.ok) throw new ShopOrderDraftError("invalid_order");

    const { breakdown } = await resolveShopOrderDiscounts({
      perks,
      subtotalAmountToman: result.snapshot.subtotalAmountToman,
      couponCode: options?.couponCode,
    });
    const draftDeliveryNote = buildDiscountDeliveryNote(undefined, breakdown);

    const order = await tx.shopOrder.create({
      data: {
        orderRef: `BYTE-P-${randomUUID()}`,
        userId,
        status: "DRAFT",
        paymentStatus: "NOT_STARTED",
        currency: "TOMAN",
        subtotalAmountToman: result.snapshot.subtotalAmountToman,
        shippingAmountToman: null,
        totalAmountToman: null,
        ...(draftDeliveryNote ? { deliveryNote: draftDeliveryNote } : {}),
        items: {
          create: result.snapshot.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            productSlug: item.productSlug,
            productNameFa: item.productNameFa,
            productNameEn: item.productNameEn,
            productSku: item.productSku,
            variantNameFa: item.variantNameFa,
            variantNameEn: item.variantNameEn,
            variantSku: item.variantSku,
            unitPriceAmountToman: item.unitPriceAmountToman,
            quantity: item.quantity,
            lineTotalAmountToman: item.lineTotalAmountToman,
            currency: "TOMAN",
          })),
        },
      },
      select: {
        id: true,
        orderRef: true,
        status: true,
        paymentStatus: true,
        currency: true,
        subtotalAmountToman: true,
        shippingAmountToman: true,
        totalAmountToman: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            productId: true,
            variantId: true,
            productSlug: true,
            productNameFa: true,
            productNameEn: true,
            productSku: true,
            variantNameFa: true,
            variantNameEn: true,
            variantSku: true,
            unitPriceAmountToman: true,
            quantity: true,
            lineTotalAmountToman: true,
            currency: true,
          },
        },
      },
    });

    const reservationExpiresAt = await reserveOrderInventory(
      tx,
      order.id,
      order.items,
      products,
      result.snapshot.items,
    );

    return { ...order, reservationExpiresAt, pricingBreakdown: breakdown };
  }, { maxWait: 5_000, timeout: 10_000 });
}

type ReservableProduct = {
  id: string;
  stockQuantity: number | null;
  variants: Array<{ id: string; stockQuantity: number | null }>;
};

async function reserveOrderInventory(
  tx: Prisma.TransactionClient,
  orderId: string,
  orderItems: Array<{ id: string; productId: string | null; variantId: string | null }>,
  products: ReservableProduct[],
  snapshotItems: Array<ShopOrderLineCandidate & { lineTotalAmountToman: bigint }>,
): Promise<Date | null> {
  const byId = new Map(products.map((product) => [product.id, product]));
  const reservationLines: Array<{
    orderItemId: string;
    productId: string;
    variantId: string | null;
    target: "PRODUCT" | "VARIANT";
    quantity: number;
  }> = [];

  for (const candidate of snapshotItems) {
    const product = byId.get(candidate.productId)!;
    const variant = candidate.variantId
      ? product.variants.find((entry) => entry.id === candidate.variantId)
      : undefined;
    const orderItem = orderItems.find((entry) =>
      entry.productId === candidate.productId && entry.variantId === (candidate.variantId ?? null),
    );
    if (!orderItem) throw new Error("shop_order_item_snapshot_missing");

    if (candidate.variantId && variant?.stockQuantity != null) {
      reservationLines.push({
        orderItemId: orderItem.id,
        productId: product.id,
        variantId: variant.id,
        target: "VARIANT",
        quantity: candidate.quantity,
      });
    } else if (product.stockQuantity != null) {
      reservationLines.push({
        orderItemId: orderItem.id,
        productId: product.id,
        variantId: null,
        target: "PRODUCT",
        quantity: candidate.quantity,
      });
    }
  }

  if (!reservationLines.length) return null;

  const orderedLines = [...reservationLines].sort((a, b) =>
    `${a.target}:${a.target === "PRODUCT" ? a.productId : a.variantId}`
      .localeCompare(`${b.target}:${b.target === "PRODUCT" ? b.productId : b.variantId}`),
  );
  for (const line of orderedLines) {
    const changed = line.target === "PRODUCT"
      ? await tx.$executeRaw`
          UPDATE "Product"
          SET "reservedQuantity" = "reservedQuantity" + ${line.quantity}, "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ${line.productId}
            AND "inStock" = TRUE
            AND "stockQuantity" IS NOT NULL
            AND "stockQuantity" - "reservedQuantity" >= ${line.quantity}
        `
      : await tx.$executeRaw`
          UPDATE "ProductVariant" AS v
          SET "reservedQuantity" = v."reservedQuantity" + ${line.quantity}, "updatedAt" = CURRENT_TIMESTAMP
          WHERE v."id" = ${line.variantId}
            AND v."productId" = ${line.productId}
            AND v."published" = TRUE
            AND v."statusFa" = 'published'
            AND v."statusEn" = 'published'
            AND v."stockQuantity" IS NOT NULL
            AND v."stockQuantity" - v."reservedQuantity" >= ${line.quantity}
            AND EXISTS (
              SELECT 1 FROM "Product" p
              WHERE p."id" = v."productId" AND p."inStock" = TRUE
            )
        `;
    if (changed !== 1) throw new ShopOrderDraftError("stock_unavailable");
  }

  const reservationExpiresAt = new Date(Date.now() + INVENTORY_RESERVATION_MS);
  await tx.shopInventoryReservation.create({
    data: {
      orderId,
      expiresAt: reservationExpiresAt,
      items: { create: reservationLines },
    },
  });
  return reservationExpiresAt;
}

function parseOptionalTomanSetting(value: string | undefined): bigint | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!/^\d{1,12}$/.test(trimmed)) return undefined;
  return BigInt(trimmed);
}

/**
 * Create a payable order awaiting gateway settlement: validates catalog prices,
 * partner approval, saved-cart price snapshots, shipping quote (Pishtaz/Tipax),
 * locks inventory for 15 minutes, and splits seller fulfillments.
 */
export async function createPayableShopOrder(
  userId: string,
  requestedItems: Array<{ productId?: string; productSlug?: string; variantId?: string; quantity: number }>,
  shipping: ShopShippingInput,
  options?: { couponCode?: string | null },
) {
  const [viewer, perks] = await Promise.all([
    resolveViewer(),
    preloadClubShopPerks(userId),
  ]);
  const allowedPaid = viewer.userId === userId && viewer.accessLevel !== "public";
  const requestedIds = requestedItems.flatMap((item) => item.productId ? [item.productId] : []);
  const requestedSlugs = requestedItems.flatMap((item) => item.productSlug ? [item.productSlug] : []);
  const variantIds = [...new Set(requestedItems.flatMap((item) => item.variantId ? [item.variantId] : []))];

  await releaseExpiredShopInventoryReservations();

  return db.$transaction(async (tx) => {
    const resolvedCatalog = await tx.product.findMany({
      where: {
        OR: [
          ...(requestedIds.length ? [{ id: { in: [...new Set(requestedIds)] } }] : []),
          ...(requestedSlugs.length ? [{ slug: { in: [...new Set(requestedSlugs)] } }] : []),
        ],
      },
      select: { id: true, slug: true },
    });
    const idByLookup = new Map<string, string>();
    for (const entry of resolvedCatalog) {
      idByLookup.set(`id:${entry.id}`, entry.id);
      idByLookup.set(`slug:${entry.slug}`, entry.id);
    }

    const normalizedRequests = requestedItems.map((item) => {
      const resolvedId = item.productId
        ? idByLookup.get(`id:${item.productId}`)
        : item.productSlug
          ? idByLookup.get(`slug:${item.productSlug}`)
          : undefined;
      if (!resolvedId) throw new ShopOrderDraftError("item_unavailable");
      return { productId: resolvedId, variantId: item.variantId, quantity: item.quantity };
    });

    const productIds = [...new Set(normalizedRequests.map((item) => item.productId))];
    for (const productId of [...productIds].sort()) {
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
    }
    for (const variantId of [...variantIds].sort()) {
      await tx.$queryRaw`SELECT "id" FROM "ProductVariant" WHERE "id" = ${variantId} FOR UPDATE`;
    }

    const [products, shippingSettings] = await Promise.all([
      tx.product.findMany({
        where: {
          id: { in: productIds },
          published: true,
          ...(allowedPaid ? {} : { isPro: false }),
          inStock: true,
          statusFa: "published",
          statusEn: "published",
          approvalStatus: "approved",
          OR: [{ partnerId: null }, { partner: { status: "approved" } }],
        },
        select: {
          id: true,
          slug: true,
          nameFa: true,
          nameEn: true,
          sku: true,
          priceAmountToman: true,
          stockQuantity: true,
          reservedQuantity: true,
          partnerId: true,
          partner: { select: { id: true, businessName: true, commissionRate: true, status: true } },
          variants: {
            where: {
              id: { in: variantIds.length ? variantIds : ["__no_variant_requested__"] },
              published: true,
              ...(allowedPaid ? {} : { isPro: false }),
              statusFa: "published",
              statusEn: "published",
            },
            select: {
              id: true,
              productId: true,
              nameFa: true,
              nameEn: true,
              sku: true,
              priceAmountToman: true,
              stockQuantity: true,
              reservedQuantity: true,
            },
          },
        },
      }),
      tx.setting.findMany({
        where: { key: { in: [...SHIPPING_SETTING_KEYS] } },
        select: { key: true, value: true },
      }),
    ]);

    const byId = new Map(products.map((product) => [product.id, product]));
    if (products.length !== productIds.length) throw new ShopOrderDraftError("item_unavailable");

    const candidates = normalizedRequests.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new ShopOrderDraftError("item_unavailable");
      const variant = item.variantId
        ? product.variants.find((candidate) => candidate.id === item.variantId && candidate.productId === product.id)
        : undefined;
      if (item.variantId && !variant) throw new ShopOrderDraftError("item_unavailable");

      const price = variant ? variant.priceAmountToman : product.priceAmountToman;
      if (price == null || price <= BigInt(0)) throw new ShopOrderDraftError("price_review_required");
      return {
        productId: product.id,
        variantId: variant?.id ?? null,
        productSlug: product.slug,
        productNameFa: product.nameFa,
        productNameEn: product.nameEn,
        productSku: product.sku,
        variantNameFa: variant?.nameFa ?? null,
        variantNameEn: variant?.nameEn ?? null,
        variantSku: variant?.sku ?? null,
        unitPriceAmountToman: price,
        quantity: item.quantity,
      };
    });

    const cart = await tx.shopCart.findUnique({
      where: { userId },
      select: { items: { select: { productId: true, quantity: true, unitPriceSnapshotToman: true } } },
    });
    if (cart) {
      const cartLines = new Map(cart.items.map((item) => [item.productId, item]));
      for (const candidate of candidates) {
        const cartLine = cartLines.get(candidate.productId);
        if (!cartLine) continue;
        const parentProduct = byId.get(candidate.productId);
        const matchesLine =
          cartLine.unitPriceSnapshotToman != null &&
          (cartLine.unitPriceSnapshotToman === candidate.unitPriceAmountToman ||
            (candidate.variantId != null &&
              parentProduct?.priceAmountToman != null &&
              cartLine.unitPriceSnapshotToman === parentProduct.priceAmountToman));
        if (!matchesLine) {
          throw new ShopOrderDraftError("price_review_required");
        }
      }
    }

    const result = snapshotShopOrder(candidates);
    if (!result.ok) throw new ShopOrderDraftError("invalid_order");

    const { breakdown, clubFreeShippingToman, discountedSubtotalToman, validatedCoupon } =
      await resolveShopOrderDiscounts({
        perks,
        subtotalAmountToman: result.snapshot.subtotalAmountToman,
        couponCode: options?.couponCode,
      });

    const settingMap = new Map(shippingSettings.map((row) => [row.key, row.value]));
    const settingFreeOver =
      parseOptionalTomanSetting(settingMap.get("shop_shipping_free_over_toman")) ??
      SHOP_SHIPPING_METHODS.pishtaz.freeOverToman;
    const effectiveFreeOver =
      clubFreeShippingToman != null &&
      (settingFreeOver == null || clubFreeShippingToman < settingFreeOver)
        ? clubFreeShippingToman
        : settingFreeOver;

    const quote = quoteShopShipping(shipping.shippingMethod, result.snapshot.subtotalAmountToman, {
      pishtazFeeToman: parseOptionalTomanSetting(settingMap.get("shop_shipping_pishtaz_toman")),
      freeOverToman: effectiveFreeOver ?? undefined,
    });

    const payableTotalToman = discountedSubtotalToman + quote.shippingAmountToman;
    if (payableTotalToman < MIN_PAYABLE_TOMAN || payableTotalToman > MAX_GATEWAY_AMOUNT_TOMAN) {
      throw new ShopOrderDraftError("invalid_order");
    }

    if (validatedCoupon) {
      const redeemed = await tryIncrementCouponRedemption(
        validatedCoupon.code,
        validatedCoupon.maxRedemptions,
        tx,
      );
      if (!redeemed) {
        throw new ShopOrderDraftError("invalid_coupon", "redemption_limit_reached");
      }
    }

    const order = await tx.shopOrder.create({
      data: {
        orderRef: `BYTE-P-${randomUUID()}`,
        userId,
        status: "AWAITING_PAYMENT",
        paymentStatus: "PENDING",
        currency: "TOMAN",
        subtotalAmountToman: result.snapshot.subtotalAmountToman,
        shippingAmountToman: quote.shippingAmountToman,
        totalAmountToman: payableTotalToman,
        countryCode: shipping.countryCode,
        shippingMethod: quote.method,
        shippingPaymentMode: quote.paymentMode,
        recipientName: shipping.recipientName,
        recipientPhone: shipping.recipientPhone,
        province: shipping.province,
        city: shipping.city,
        addressLine: shipping.addressLine,
        postalCode: shipping.postalCode,
        deliveryNote: buildDiscountDeliveryNote(shipping.deliveryNote, breakdown),
        items: {
          create: result.snapshot.items.map((item) => {
            const product = byId.get(item.productId)!;
            return {
              productId: item.productId,
              variantId: item.variantId,
              partnerId: product.partnerId,
              productSlug: item.productSlug,
              productNameFa: item.productNameFa,
              productNameEn: item.productNameEn,
              productSku: item.productSku,
              variantNameFa: item.variantNameFa,
              variantNameEn: item.variantNameEn,
              variantSku: item.variantSku,
              unitPriceAmountToman: item.unitPriceAmountToman,
              quantity: item.quantity,
              lineTotalAmountToman: item.lineTotalAmountToman,
              currency: "TOMAN",
            };
          }),
        },
      },
      select: {
        id: true,
        orderRef: true,
        status: true,
        paymentStatus: true,
        currency: true,
        subtotalAmountToman: true,
        shippingAmountToman: true,
        totalAmountToman: true,
        shippingMethod: true,
        shippingPaymentMode: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            productId: true,
            variantId: true,
            partnerId: true,
            productSlug: true,
            productNameFa: true,
            productNameEn: true,
            productSku: true,
            variantNameFa: true,
            variantNameEn: true,
            variantSku: true,
            unitPriceAmountToman: true,
            quantity: true,
            lineTotalAmountToman: true,
            currency: true,
          },
        },
      },
    });

    const reservationExpiresAt = await reserveOrderInventory(
      tx,
      order.id,
      order.items,
      products,
      result.snapshot.items,
    );

    const groupedBySeller = new Map<string, {
      partnerId: string | null;
      partnerBusinessName: string | null;
      commissionRate: number;
      subtotalAmountToman: bigint;
      itemIds: string[];
    }>();
    for (const item of order.items) {
      const sellerKey = item.partnerId ?? "__byte__";
      const product = item.productId ? byId.get(item.productId) : undefined;
      const group = groupedBySeller.get(sellerKey) ?? {
        partnerId: item.partnerId,
        partnerBusinessName: product?.partner?.businessName ?? (item.partnerId ? null : "BYTE"),
        commissionRate: product?.partner?.commissionRate ?? 0,
        subtotalAmountToman: BigInt(0),
        itemIds: [],
      };
      group.subtotalAmountToman += item.lineTotalAmountToman;
      group.itemIds.push(item.id);
      groupedBySeller.set(sellerKey, group);
    }

    for (const group of groupedBySeller.values()) {
      const split = group.partnerId
        ? computePartnerCommission(group.subtotalAmountToman, group.commissionRate)
        : { commissionAmountToman: BigInt(0), payoutAmountToman: group.subtotalAmountToman };
      const fulfillment = await tx.shopPartnerFulfillment.create({
        data: {
          orderId: order.id,
          partnerId: group.partnerId,
          partnerBusinessName: group.partnerBusinessName,
          commissionRate: group.partnerId ? group.commissionRate : 0,
          subtotalAmountToman: group.subtotalAmountToman,
          commissionAmountToman: split.commissionAmountToman,
          payoutAmountToman: split.payoutAmountToman,
          status: "PENDING_PAYMENT",
          carrier: quote.method,
        },
        select: { id: true },
      });
      await tx.shopOrderItem.updateMany({
        where: { id: { in: group.itemIds } },
        data: { fulfillmentId: fulfillment.id },
      });
    }

    return {
      ...order,
      reservationExpiresAt,
      freeShippingApplied: quote.freeShippingApplied,
      pricingBreakdown: breakdown,
    };
  }, { maxWait: 5_000, timeout: 10_000 });
}
