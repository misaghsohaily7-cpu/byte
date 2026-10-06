-- I1 INFLUENCER PROFILE — additive columns on User (no data loss).
-- The handle is lowercased by the app on every write, so the plain unique
-- index below effectively enforces case-insensitive uniqueness.
-- bio Fa/En and avatar are REUSED from the existing C1 author-profile columns.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "instagramFollowers" INTEGER,
ADD COLUMN     "instagramHandle" TEXT,
ADD COLUMN     "isVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "specialty" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_instagramHandle_key" ON "User"("instagramHandle");
