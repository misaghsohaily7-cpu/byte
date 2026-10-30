CREATE TYPE "ShopOrderStatus" AS ENUM (
  'DRAFT',
  'AWAITING_PAYMENT',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED'
);

CREATE TYPE "ShopOrderPaymentStatus" AS ENUM (
  'NOT_STARTED',
  'PENDING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'UNKNOWN',
  'REFUNDED'
);

CREATE TABLE "ShopOrder" (
  "id" TEXT NOT NULL,
  "orderRef" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "ShopOrderStatus" NOT NULL DEFAULT 'DRAFT',
  "paymentStatus" "ShopOrderPaymentStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "currency" TEXT NOT NULL DEFAULT 'TOMAN',
  "subtotalAmountToman" BIGINT NOT NULL,
  "shippingAmountToman" BIGINT,
  "totalAmountToman" BIGINT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShopOrder_amounts_check" CHECK (
    "subtotalAmountToman" >= 0 AND
    ("shippingAmountToman" IS NULL OR "shippingAmountToman" >= 0) AND
    ("totalAmountToman" IS NULL OR (
      "shippingAmountToman" IS NOT NULL AND
      "totalAmountToman" = "subtotalAmountToman" + "shippingAmountToman"
    ))
  ),
  CONSTRAINT "ShopOrder_currency_check" CHECK ("currency" = 'TOMAN')
);

CREATE TABLE "ShopOrderItem" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "productId" TEXT,
  "variantId" TEXT,
  "productSlug" TEXT NOT NULL,
  "productNameFa" TEXT NOT NULL,
  "productNameEn" TEXT NOT NULL,
  "productSku" TEXT,
  "variantNameFa" TEXT,
  "variantNameEn" TEXT,
  "variantSku" TEXT,
  "unitPriceAmountToman" BIGINT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "lineTotalAmountToman" BIGINT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'TOMAN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShopOrderItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShopOrderItem_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99),
  CONSTRAINT "ShopOrderItem_amounts_check" CHECK (
    "unitPriceAmountToman" > 0 AND
    "lineTotalAmountToman" = "unitPriceAmountToman" * "quantity"
  ),
  CONSTRAINT "ShopOrderItem_currency_check" CHECK ("currency" = 'TOMAN')
);

CREATE UNIQUE INDEX "ShopOrder_orderRef_key" ON "ShopOrder"("orderRef");
CREATE INDEX "ShopOrder_userId_createdAt_idx" ON "ShopOrder"("userId", "createdAt");
CREATE INDEX "ShopOrder_status_createdAt_idx" ON "ShopOrder"("status", "createdAt");
CREATE INDEX "ShopOrder_paymentStatus_createdAt_idx" ON "ShopOrder"("paymentStatus", "createdAt");
CREATE INDEX "ShopOrderItem_orderId_idx" ON "ShopOrderItem"("orderId");
CREATE INDEX "ShopOrderItem_productId_idx" ON "ShopOrderItem"("productId");
CREATE INDEX "ShopOrderItem_variantId_idx" ON "ShopOrderItem"("variantId");

ALTER TABLE "ShopOrder"
  ADD CONSTRAINT "ShopOrder_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ShopOrderItem"
  ADD CONSTRAINT "ShopOrderItem_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "ShopOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopOrderItem"
  ADD CONSTRAINT "ShopOrderItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ShopOrderItem"
  ADD CONSTRAINT "ShopOrderItem_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
