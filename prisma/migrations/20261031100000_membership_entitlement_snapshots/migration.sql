ALTER TABLE "Subscription" ADD COLUMN "entitlementSnapshot" JSONB;
ALTER TABLE "Payment" ADD COLUMN "entitlementSnapshot" JSONB;
ALTER TABLE "MembershipPeriod" ADD COLUMN "entitlementSnapshot" JSONB;
