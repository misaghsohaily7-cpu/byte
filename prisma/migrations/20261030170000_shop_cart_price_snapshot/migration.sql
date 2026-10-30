-- Preserve the server-known price when a cart line is first created. Existing
-- rows stay NULL because their historical price cannot be reconstructed.
-- This value is informational only; payable prices always come from catalog.
ALTER TABLE "ShopCartItem"
  ADD COLUMN "unitPriceSnapshotToman" BIGINT;

ALTER TABLE "ShopCartItem"
  ADD CONSTRAINT "ShopCartItem_unitPriceSnapshotToman_check"
  CHECK ("unitPriceSnapshotToman" IS NULL OR "unitPriceSnapshotToman" > 0);
