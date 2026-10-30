-- Each settled paid term gets an immutable row. Existing payment records are
-- intentionally not backfilled: their precise effective period cannot be
-- reconstructed safely from the current subscription snapshot alone.
CREATE TABLE "MembershipPeriod" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "subscriptionId" TEXT,
  "paymentId" TEXT NOT NULL,
  "planId" TEXT,
  "planNameFa" TEXT,
  "planNameEn" TEXT,
  "planInterval" TEXT,
  "accessLevel" TEXT,
  "periodDays" INTEGER NOT NULL,
  "amount" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MembershipPeriod_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MembershipPeriod_paymentId_key" ON "MembershipPeriod"("paymentId");
CREATE INDEX "MembershipPeriod_userId_startedAt_idx" ON "MembershipPeriod"("userId", "startedAt");
CREATE INDEX "MembershipPeriod_subscriptionId_startedAt_idx" ON "MembershipPeriod"("subscriptionId", "startedAt");

ALTER TABLE "MembershipPeriod" ADD CONSTRAINT "MembershipPeriod_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MembershipPeriod" ADD CONSTRAINT "MembershipPeriod_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MembershipPeriod" ADD CONSTRAINT "MembershipPeriod_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
