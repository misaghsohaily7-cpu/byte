CREATE TABLE "ShopCart" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopCart_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShopCartItem" (
  "id" TEXT NOT NULL,
  "cartId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShopCartItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShopCartItem_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99)
);

CREATE TABLE "ShopCartRequest" (
  "id" TEXT NOT NULL,
  "cartId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "ignoredSlugs" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShopCartRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShopCart_userId_key" ON "ShopCart"("userId");
CREATE INDEX "ShopCart_updatedAt_idx" ON "ShopCart"("updatedAt");
CREATE UNIQUE INDEX "ShopCartItem_cartId_productId_key" ON "ShopCartItem"("cartId", "productId");
CREATE INDEX "ShopCartItem_productId_idx" ON "ShopCartItem"("productId");
CREATE INDEX "ShopCartItem_cartId_createdAt_idx" ON "ShopCartItem"("cartId", "createdAt");
CREATE UNIQUE INDEX "ShopCartRequest_cartId_requestId_key" ON "ShopCartRequest"("cartId", "requestId");
CREATE INDEX "ShopCartRequest_createdAt_idx" ON "ShopCartRequest"("createdAt");

ALTER TABLE "ShopCart"
  ADD CONSTRAINT "ShopCart_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopCartItem"
  ADD CONSTRAINT "ShopCartItem_cartId_fkey"
  FOREIGN KEY ("cartId") REFERENCES "ShopCart"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopCartItem"
  ADD CONSTRAINT "ShopCartItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopCartRequest"
  ADD CONSTRAINT "ShopCartRequest_cartId_fkey"
  FOREIGN KEY ("cartId") REFERENCES "ShopCart"("id") ON DELETE CASCADE ON UPDATE CASCADE;
