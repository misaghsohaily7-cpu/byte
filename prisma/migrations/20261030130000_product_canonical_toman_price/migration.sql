-- Additive only: existing editorial prices remain intact for manual review.
-- A null amount explicitly means there is no verified numeric selling price.
ALTER TABLE "Product" ADD COLUMN "priceAmountToman" BIGINT;
ALTER TABLE "ProductVariant" ADD COLUMN "priceAmountToman" BIGINT;
