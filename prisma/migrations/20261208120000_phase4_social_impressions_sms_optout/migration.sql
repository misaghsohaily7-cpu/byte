-- AlterTable
ALTER TABLE "User" ADD COLUMN "smsOptOut" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN "parentId" TEXT,
ADD COLUMN "photoUrl" TEXT;

-- AlterTable
ALTER TABLE "AdCampaign" ADD COLUMN "impressionCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CookLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recipeSlug" TEXT NOT NULL,
    "variationSlug" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL DEFAULT '',
    "variationFa" TEXT NOT NULL DEFAULT '',
    "variationEn" TEXT NOT NULL DEFAULT '',
    "vertical" TEXT NOT NULL DEFAULT 'cooking',
    "note" TEXT,
    "photoUrl" TEXT,
    "cookedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CookLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecipeRating" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recipeSlug" TEXT NOT NULL,
    "variationSlug" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "reviewNote" TEXT,
    "photoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecipeRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Follow" (
    "id" TEXT NOT NULL,
    "followerId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Follow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Comment_parentId_idx" ON "Comment"("parentId");

-- CreateIndex
CREATE INDEX "CookLog_userId_cookedAt_idx" ON "CookLog"("userId", "cookedAt");

-- CreateIndex
CREATE INDEX "CookLog_recipeSlug_idx" ON "CookLog"("recipeSlug");

-- CreateIndex
CREATE INDEX "CookLog_recipeSlug_variationSlug_idx" ON "CookLog"("recipeSlug", "variationSlug");

-- CreateIndex
CREATE INDEX "RecipeRating_recipeSlug_idx" ON "RecipeRating"("recipeSlug");

-- CreateIndex
CREATE INDEX "RecipeRating_recipeSlug_variationSlug_idx" ON "RecipeRating"("recipeSlug", "variationSlug");

-- CreateIndex
CREATE UNIQUE INDEX "RecipeRating_userId_recipeSlug_variationSlug_key" ON "RecipeRating"("userId", "recipeSlug", "variationSlug");

-- CreateIndex
CREATE INDEX "Follow_targetType_targetId_idx" ON "Follow"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "Follow_followerId_createdAt_idx" ON "Follow"("followerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Follow_followerId_targetType_targetId_key" ON "Follow"("followerId", "targetType", "targetId");

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CookLog" ADD CONSTRAINT "CookLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeRating" ADD CONSTRAINT "RecipeRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Follow" ADD CONSTRAINT "Follow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
