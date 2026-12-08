-- Add physical unique code columns for User, Partner, and Subscription
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "accountCode" TEXT;
ALTER TABLE "Partner" ADD COLUMN IF NOT EXISTS "partnerCode" TEXT;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "membershipCode" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "User_accountCode_key" ON "User"("accountCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Partner_partnerCode_key" ON "Partner"("partnerCode");
CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_membershipCode_key" ON "Subscription"("membershipCode");
