-- I7 REFERRAL SYSTEM — additive columns on User (no data loss).
-- inviteCode is unique (multiple NULLs allowed); firstRecipeApprovedAt marks
-- a referral's success (friend's first recipe approved).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "firstRecipeApprovedAt" TIMESTAMP(3),
ADD COLUMN     "inviteCode" TEXT,
ADD COLUMN     "referredAt" TIMESTAMP(3),
ADD COLUMN     "referredBy" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_inviteCode_key" ON "User"("inviteCode");

-- CreateIndex
CREATE INDEX "User_referredBy_idx" ON "User"("referredBy");
