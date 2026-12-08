-- CreateEnum
CREATE TYPE "ShopFulfillmentStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- AlterTable
ALTER TABLE "ShopOrder"
ADD COLUMN "countryCode" TEXT NOT NULL DEFAULT 'IR',
ADD COLUMN "shippingMethod" TEXT,
ADD COLUMN "shippingPaymentMode" TEXT,
ADD COLUMN "recipientName" TEXT,
ADD COLUMN "recipientPhone" TEXT,
ADD COLUMN "province" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "addressLine" TEXT,
ADD COLUMN "postalCode" TEXT,
ADD COLUMN "deliveryNote" TEXT;

-- AlterTable
ALTER TABLE "ShopOrderItem"
ADD COLUMN "partnerId" TEXT,
ADD COLUMN "fulfillmentId" TEXT;

-- CreateTable
CREATE TABLE "ShopPartnerFulfillment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "partnerId" TEXT,
    "partnerBusinessName" TEXT,
    "commissionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "subtotalAmountToman" BIGINT NOT NULL,
    "commissionAmountToman" BIGINT NOT NULL,
    "payoutAmountToman" BIGINT NOT NULL,
    "status" "ShopFulfillmentStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "carrier" TEXT,
    "trackingCode" TEXT,
    "shippedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopPartnerFulfillment_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Payment"
ADD COLUMN "shopOrderId" TEXT;

-- CreateIndex
CREATE INDEX "ShopOrderItem_partnerId_idx" ON "ShopOrderItem"("partnerId");

-- CreateIndex
CREATE INDEX "ShopOrderItem_fulfillmentId_idx" ON "ShopOrderItem"("fulfillmentId");

-- CreateIndex
CREATE INDEX "ShopPartnerFulfillment_orderId_idx" ON "ShopPartnerFulfillment"("orderId");

-- CreateIndex
CREATE INDEX "ShopPartnerFulfillment_partnerId_status_createdAt_idx" ON "ShopPartnerFulfillment"("partnerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_shopOrderId_idx" ON "Payment"("shopOrderId");

-- AddForeignKey
ALTER TABLE "ShopOrderItem" ADD CONSTRAINT "ShopOrderItem_fulfillmentId_fkey" FOREIGN KEY ("fulfillmentId") REFERENCES "ShopPartnerFulfillment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopPartnerFulfillment" ADD CONSTRAINT "ShopPartnerFulfillment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ShopOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopPartnerFulfillment" ADD CONSTRAINT "ShopPartnerFulfillment_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_shopOrderId_fkey" FOREIGN KEY ("shopOrderId") REFERENCES "ShopOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
