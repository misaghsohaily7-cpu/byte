-- I8 ACTIVITY TIERS — additive columns on User (no data loss).
-- Default 'bronze' keeps every existing influencer at the baseline tier.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activityTier" TEXT NOT NULL DEFAULT 'bronze',
ADD COLUMN     "tierGraceUntil" TIMESTAMP(3),
ADD COLUMN     "tierUpdatedAt" TIMESTAMP(3);
