CREATE TYPE "ShopInventoryReservationStatus" AS ENUM (
  'ACTIVE',
  'EXPIRED',
  'RELEASED',
  'COMMITTED'
);

CREATE TYPE "ShopInventoryReservationTarget" AS ENUM (
  'PRODUCT',
  'VARIANT'
);

ALTER TABLE "Product"
  ADD COLUMN "stockQuantity" INTEGER,
  ADD COLUMN "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "Product_inventory_quantities_check" CHECK (
    "reservedQuantity" >= 0 AND
    ("stockQuantity" IS NULL OR ("stockQuantity" >= 0 AND "reservedQuantity" <= "stockQuantity"))
  );

ALTER TABLE "ProductVariant"
  ADD COLUMN "stockQuantity" INTEGER,
  ADD COLUMN "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "ProductVariant_inventory_quantities_check" CHECK (
    "reservedQuantity" >= 0 AND
    ("stockQuantity" IS NULL OR ("stockQuantity" >= 0 AND "reservedQuantity" <= "stockQuantity"))
  );

CREATE TABLE "ShopInventoryReservation" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "status" "ShopInventoryReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopInventoryReservation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShopInventoryReservationItem" (
  "id" TEXT NOT NULL,
  "reservationId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "productId" TEXT,
  "variantId" TEXT,
  "target" "ShopInventoryReservationTarget" NOT NULL,
  "quantity" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShopInventoryReservationItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShopInventoryReservationItem_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99)
);

CREATE UNIQUE INDEX "ShopInventoryReservation_orderId_key" ON "ShopInventoryReservation"("orderId");
CREATE INDEX "ShopInventoryReservation_status_expiresAt_idx" ON "ShopInventoryReservation"("status", "expiresAt");
CREATE UNIQUE INDEX "ShopInventoryReservationItem_orderItemId_key" ON "ShopInventoryReservationItem"("orderItemId");
CREATE INDEX "ShopInventoryReservationItem_reservationId_idx" ON "ShopInventoryReservationItem"("reservationId");
CREATE INDEX "ShopInventoryReservationItem_productId_idx" ON "ShopInventoryReservationItem"("productId");
CREATE INDEX "ShopInventoryReservationItem_variantId_idx" ON "ShopInventoryReservationItem"("variantId");

ALTER TABLE "ShopInventoryReservation"
  ADD CONSTRAINT "ShopInventoryReservation_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "ShopOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopInventoryReservationItem"
  ADD CONSTRAINT "ShopInventoryReservationItem_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "ShopInventoryReservation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ShopInventoryReservationItem_orderItemId_fkey"
  FOREIGN KEY ("orderItemId") REFERENCES "ShopOrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ShopInventoryReservationItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ShopInventoryReservationItem_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
