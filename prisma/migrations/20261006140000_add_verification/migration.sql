-- I6 INSTAGRAM HANDLE VERIFICATION — additive columns on User (no data loss).
-- None of these are unique/indexed; they are read with the user row.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "handleCheckResult" TEXT,
ADD COLUMN     "handleCheckedAt" TIMESTAMP(3),
ADD COLUMN     "verificationNote" TEXT,
ADD COLUMN     "verificationProof" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedBy" TEXT;
