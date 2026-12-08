import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { resolveViewer } from "@/lib/membership";
import { normalizeCartItems, type SyncedCartItem } from "@/lib/cart-sync";
import { isProductAvailable } from "@/lib/product-availability";

export type ShopCartRequest =
  | { action: "add"; requestId: string; slug: string; qty: number }
  | { action: "set"; requestId: string; slug: string; qty: number }
  | { action: "accept-price"; requestId: string; slug: string; expectedPriceToman: string }
  | { action: "remove"; requestId: string; slug: string }
  | { action: "clear"; requestId: string }
  | { action: "merge"; requestId: string; items: SyncedCartItem[] };

export class ShopCartError extends Error {
  constructor(
    readonly code: "cart_item_unavailable" | "request_id_reused" | "price_review_required" | "cart_item_missing",
    readonly currentPriceToman?: string,
  ) {
    super(code);
    this.name = "ShopCartError";
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

type CartView = { revision: number; items: Array<SyncedCartItem & { unitPriceToman: string | null }>; ignoredSlugs: string[] };

export type ShopCartVariantStatus = {
  id: string;
  nameFa: string;
  nameEn: string;
  available: boolean;
  priceToman: string | null;
};

export type ShopCartProductStatus = {
  slug: string;
  available: boolean;
  priceToman: string | null;
  variants?: ShopCartVariantStatus[];
};

/**
 * Read current public prices and availability for a bounded guest-cart list.
 * This deliberately bypasses the cached site catalog snapshot: a cart must
 * not keep showing a price or stock state from a previous ISR render.
 */
export async function getCurrentShopCartProductStatuses(
  slugs: string[],
  allowRestricted: boolean,
): Promise<ShopCartProductStatus[]> {
  const requested = [...new Set(slugs)].slice(0, 100);
  if (!requested.length) return [];

  const rows = await db.product.findMany({
    where: {
      slug: { in: requested },
      published: true,
      statusFa: "published",
      statusEn: "published",
      approvalStatus: "approved",
      ...(allowRestricted ? {} : { isPro: false }),
    },
    select: {
      slug: true,
      inStock: true,
      stockQuantity: true,
      reservedQuantity: true,
      priceAmountToman: true,
      variants: {
        where: {
          published: true,
          statusFa: "published",
          statusEn: "published",
          ...(allowRestricted ? {} : { isPro: false }),
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          nameFa: true,
          nameEn: true,
          stockQuantity: true,
          reservedQuantity: true,
          priceAmountToman: true,
        },
      },
    },
  });
  const bySlug = new Map(rows.map((row) => [row.slug, row]));

  return requested.map((slug) => {
    const row = bySlug.get(slug);
    if (!row) return { slug, available: false, priceToman: null };
    const variants: ShopCartVariantStatus[] = (row.variants ?? []).map((variant) => ({
      id: variant.id,
      nameFa: variant.nameFa ?? variant.nameEn ?? "",
      nameEn: variant.nameEn ?? variant.nameFa ?? "",
      available: isProductAvailable(
        row.inStock,
        variant.stockQuantity ?? row.stockQuantity,
        variant.stockQuantity != null ? variant.reservedQuantity : row.reservedQuantity,
      ),
      priceToman:
        variant.priceAmountToman != null && variant.priceAmountToman > BigInt(0)
          ? variant.priceAmountToman.toString()
          : null,
    }));
    return {
      slug,
      available: isProductAvailable(row.inStock, row.stockQuantity, row.reservedQuantity),
      priceToman: row.priceAmountToman != null && row.priceAmountToman > BigInt(0)
        ? row.priceAmountToman.toString()
        : null,
      ...(variants.length > 0 ? { variants } : {}),
    };
  });
}

async function readCart(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], cartId: string): Promise<CartView> {
  const cart = await tx.shopCart.findUnique({
    where: { id: cartId },
    select: {
      revision: true,
      items: {
        orderBy: { createdAt: "asc" },
        select: { quantity: true, unitPriceSnapshotToman: true, product: { select: { slug: true } } },
      },
    },
  });
  return {
    revision: cart?.revision ?? 0,
    items: cart?.items.map((item) => ({
      slug: item.product.slug,
      qty: item.quantity,
      unitPriceToman: item.unitPriceSnapshotToman?.toString() ?? null,
    })) ?? [],
    ignoredSlugs: [],
  };
}

/** Private cart snapshot; GET never creates or mutates a cart. */
export async function getMyShopCart(userId: string): Promise<CartView> {
  const cart = await db.shopCart.findUnique({
    where: { userId },
    select: {
      revision: true,
      items: {
        orderBy: { createdAt: "asc" },
        select: { quantity: true, unitPriceSnapshotToman: true, product: { select: { slug: true } } },
      },
    },
  });
  return {
    revision: cart?.revision ?? 0,
    items: cart?.items.map((item) => ({
      slug: item.product.slug,
      qty: item.quantity,
      unitPriceToman: item.unitPriceSnapshotToman?.toString() ?? null,
    })) ?? [],
    ignoredSlugs: [],
  };
}

/**
 * Serialize all mutations on one account cart, then apply an intent against
 * its latest state. Durable request receipts make duplicate delivery safe.
 */
export async function applyShopCartRequest(userId: string, request: ShopCartRequest): Promise<CartView> {
  const viewer = await resolveViewer();
  const allowRestricted = viewer.userId === userId && viewer.accessLevel !== "public";
  const canonicalRequest = { ...request } as Record<string, unknown>;
  delete canonicalRequest.requestId;
  const payloadHash = createHash("sha256").update(JSON.stringify(canonicalRequest)).digest("hex");
  const now = Date.now();
  const receiptCutoff = new Date(now - 30 * 24 * 60 * 60 * 1000);

  // Concurrent first writes can both observe an absent cart and race on the
  // unique userId index. PostgreSQL correctly rejects one insert; retry the
  // complete transaction so that request proceeds under the now-existing row
  // lock. This retry is safe because the transaction rolled back atomically.
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await db.$transaction(async (tx) => {
    const cart = await tx.shopCart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: { id: true },
    });

    // PostgreSQL row lock gives add/remove/set/clear/merge a single account
    // order, including requests arriving at different app instances.
    await tx.$queryRaw`SELECT "id" FROM "ShopCart" WHERE "id" = ${cart.id} FOR UPDATE`;
    await tx.shopCartRequest.deleteMany({ where: { cartId: cart.id, createdAt: { lt: receiptCutoff } } });

    const prior = await tx.shopCartRequest.findUnique({
      where: { cartId_requestId: { cartId: cart.id, requestId: request.requestId } },
      select: { payloadHash: true, ignoredSlugs: true },
    });
    if (prior) {
      if (prior.payloadHash !== payloadHash) throw new ShopCartError("request_id_reused");
      const cartView = await readCart(tx, cart.id);
      return { ...cartView, ignoredSlugs: (prior.ignoredSlugs as string[] | null) ?? [] };
    }

    const availableProductWhere = {
      published: true,
      ...(allowRestricted ? {} : { isPro: false }),
      inStock: true,
      statusFa: "published",
      statusEn: "published",
      approvalStatus: "approved",
    };
    const ignoredSlugs: string[] = [];

    const findAvailable = async (slug: string) => tx.product.findFirst({
      where: { slug, ...availableProductWhere },
      select: { id: true, stockQuantity: true, reservedQuantity: true, priceAmountToman: true },
    }).then((product) => product && isProductAvailable(true, product.stockQuantity, product.reservedQuantity) ? product : null);

    switch (request.action) {
      case "add": {
        await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "slug" = ${request.slug} FOR SHARE`;
        const product = await findAvailable(request.slug);
        if (!product) throw new ShopCartError("cart_item_unavailable");
        const key = { cartId_productId: { cartId: cart.id, productId: product.id } };
        const existing = await tx.shopCartItem.findUnique({ where: key, select: { id: true, quantity: true, unitPriceSnapshotToman: true } });
        if (existing) {
          if (product.priceAmountToman == null || product.priceAmountToman <= BigInt(0) || existing.unitPriceSnapshotToman !== product.priceAmountToman) {
            throw new ShopCartError("price_review_required");
          }
          await tx.shopCartItem.update({
            where: { id: existing.id },
            data: { quantity: Math.min(99, existing.quantity + request.qty) },
          });
        } else {
          await tx.shopCartItem.create({ data: {
            cartId: cart.id,
            productId: product.id,
            quantity: request.qty,
            unitPriceSnapshotToman: product.priceAmountToman != null && product.priceAmountToman > BigInt(0) ? product.priceAmountToman : null,
          } });
        }
        break;
      }
      case "set": {
        if (request.qty > 0) {
          await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "slug" = ${request.slug} FOR SHARE`;
        }
        const currentProduct = await tx.product.findUnique({ where: { slug: request.slug }, select: { id: true } });
        const existing = currentProduct
          ? await tx.shopCartItem.findUnique({
              where: { cartId_productId: { cartId: cart.id, productId: currentProduct.id } },
              select: { id: true, quantity: true, unitPriceSnapshotToman: true },
            })
          : null;
        // A stale/unavailable line must remain removable and reducible. Only
        // an increase requires the product to pass the live availability gate.
        const isReduction = request.qty > 0 && existing !== null && request.qty <= existing.quantity;
        const availableProduct = request.qty === 0 || isReduction
          ? null
          : await findAvailable(request.slug);
        const product = request.qty === 0 || isReduction ? currentProduct : availableProduct;
        if (request.qty > 0 && !product) throw new ShopCartError("cart_item_unavailable");
        if (!product) break;
        if (request.qty > (existing?.quantity ?? 0) && existing) {
          if (!availableProduct) throw new ShopCartError("cart_item_unavailable");
          if (availableProduct.priceAmountToman == null || availableProduct.priceAmountToman <= BigInt(0) || existing.unitPriceSnapshotToman !== availableProduct.priceAmountToman) {
            throw new ShopCartError("price_review_required");
          }
        }
        if (request.qty === 0) {
          await tx.shopCartItem.deleteMany({ where: { cartId: cart.id, productId: product.id } });
          break;
        }
        if (existing) {
          await tx.shopCartItem.update({ where: { id: existing.id }, data: { quantity: request.qty } });
        } else {
          if (!availableProduct) throw new ShopCartError("cart_item_unavailable");
          await tx.shopCartItem.create({ data: {
            cartId: cart.id,
            productId: availableProduct.id,
            quantity: request.qty,
            unitPriceSnapshotToman: availableProduct.priceAmountToman != null && availableProduct.priceAmountToman > BigInt(0) ? availableProduct.priceAmountToman : null,
          } });
        }
        break;
      }
      case "accept-price": {
        await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "slug" = ${request.slug} FOR SHARE`;
        const product = await findAvailable(request.slug);
        if (!product) throw new ShopCartError("cart_item_unavailable");
        if (product.priceAmountToman == null || product.priceAmountToman <= BigInt(0)) {
          throw new ShopCartError("price_review_required");
        }
        if (product.priceAmountToman.toString() !== request.expectedPriceToman) {
          throw new ShopCartError("price_review_required", product.priceAmountToman.toString());
        }
        const item = await tx.shopCartItem.findUnique({
          where: { cartId_productId: { cartId: cart.id, productId: product.id } },
          select: { id: true },
        });
        if (!item) throw new ShopCartError("cart_item_missing");
        await tx.shopCartItem.update({ where: { id: item.id }, data: { unitPriceSnapshotToman: product.priceAmountToman } });
        break;
      }
      case "remove": {
        const product = await tx.product.findUnique({ where: { slug: request.slug }, select: { id: true } });
        if (product) await tx.shopCartItem.deleteMany({ where: { cartId: cart.id, productId: product.id } });
        break;
      }
      case "clear":
        await tx.shopCartItem.deleteMany({ where: { cartId: cart.id } });
        break;
      case "merge": {
        const guestItems = normalizeCartItems(request.items);
        const products = guestItems.length
          ? await tx.product.findMany({
              where: { slug: { in: guestItems.map((item) => item.slug) }, ...availableProductWhere },
              select: { id: true, slug: true, stockQuantity: true, reservedQuantity: true, priceAmountToman: true },
            })
          : [];
        const bySlug = new Map(products
          .filter((product) => isProductAvailable(true, product.stockQuantity, product.reservedQuantity))
          .map((product) => [product.slug, product]));
        for (const item of guestItems) {
          const product = bySlug.get(item.slug);
          if (!product) {
            ignoredSlugs.push(item.slug);
            continue;
          }
          const where = { cartId_productId: { cartId: cart.id, productId: product.id } };
          const existing = await tx.shopCartItem.findUnique({ where, select: { id: true, quantity: true } });
          if (existing) {
            await tx.shopCartItem.update({
              where: { id: existing.id },
              data: { quantity: Math.min(99, existing.quantity + item.qty) },
            });
          } else {
            await tx.shopCartItem.create({ data: {
              cartId: cart.id,
              productId: product.id,
              quantity: item.qty,
              // Guest storage is client-controlled and cannot prove what the
              // server price was at add time. Require a fresh confirmation
              // after merge instead of trusting a local price snapshot.
              unitPriceSnapshotToman: null,
            } });
          }
        }
        break;
      }
    }

    await Promise.all([
      tx.shopCart.update({ where: { id: cart.id }, data: { revision: { increment: 1 } } }),
      tx.shopCartRequest.create({
        data: { cartId: cart.id, requestId: request.requestId, payloadHash, ignoredSlugs },
      }),
    ]);
    const cartView = await readCart(tx, cart.id);
    return { ...cartView, ignoredSlugs };
      }, { maxWait: 5_000, timeout: 10_000 });
    } catch (error) {
      if (!isUniqueConstraintError(error) || attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
    }
  }
}
