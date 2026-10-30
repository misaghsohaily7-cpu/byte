-- Keep a durable audit trail when an already-paid future membership term is
-- shifted by a later renewal. The MembershipPeriod row remains the effective
-- projection while purchase facts remain immutable.
CREATE TABLE "MembershipPeriodAdjustment" (
  "id" TEXT NOT NULL,
  "membershipPeriodId" TEXT NOT NULL,
  "previousStartedAt" TIMESTAMP(3) NOT NULL,
  "previousExpiresAt" TIMESTAMP(3) NOT NULL,
  "nextStartedAt" TIMESTAMP(3) NOT NULL,
  "nextExpiresAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MembershipPeriodAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MembershipPeriodAdjustment_membershipPeriodId_createdAt_idx"
  ON "MembershipPeriodAdjustment"("membershipPeriodId", "createdAt");

ALTER TABLE "MembershipPeriodAdjustment"
  ADD CONSTRAINT "MembershipPeriodAdjustment_membershipPeriodId_fkey"
  FOREIGN KEY ("membershipPeriodId") REFERENCES "MembershipPeriod"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
