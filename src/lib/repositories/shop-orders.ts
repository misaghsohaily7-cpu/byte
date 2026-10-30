import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { resolveViewer } from "@/lib/membership";
import { snapshotShopOrder } from "@/lib/shop-order";

const INVENTORY_RESERVATION_MS = 15 * 60 * 1000;
const MAX_EXPIRY_BATCH = 100;

export class ShopOrderDraftError extends Error {
  constructor(readonly code: "item_unavailable" | "price_review_required" | "invalid_order" | "stock_unavailable") {
    super(code);
    this.name = "ShopOrderDraftError";
  }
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
) {
  const viewer = await resolveViewer();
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
        if (cartLine.unitPriceSnapshotToman == null || cartLine.unitPriceSnapshotToman !== candidate.unitPriceAmountToman) {
          throw new ShopOrderDraftError("price_review_required");
        }
      }
    }

    const result = snapshotShopOrder(candidates);
    if (!result.ok) throw new ShopOrderDraftError("invalid_order");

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

    const reservationLines: Array<{
      orderItemId: string;
      productId: string;
      variantId: string | null;
      target: "PRODUCT" | "VARIANT";
      quantity: number;
    }> = [];
    for (const candidate of result.snapshot.items) {
      const product = byId.get(candidate.productId)!;
      const variant = candidate.variantId
        ? product.variants.find((entry) => entry.id === candidate.variantId)
        : undefined;
      const orderItem = order.items.find((entry) =>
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

    let reservationExpiresAt: Date | null = null;
    if (reservationLines.length) {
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

      reservationExpiresAt = new Date(Date.now() + INVENTORY_RESERVATION_MS);
      await tx.shopInventoryReservation.create({
        data: {
          orderId: order.id,
          expiresAt: reservationExpiresAt,
          items: { create: reservationLines },
        },
      });
    }

    return { ...order, reservationExpiresAt };
  }, { maxWait: 5_000, timeout: 10_000 });
}
