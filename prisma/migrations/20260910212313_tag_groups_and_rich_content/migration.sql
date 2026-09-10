-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "seriesName" TEXT,
ADD COLUMN     "seriesPosition" INTEGER,
ADD COLUMN     "takeawaysJson" JSONB;

-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN     "careJson" JSONB,
ADD COLUMN     "faqJson" JSONB,
ADD COLUMN     "restMin" INTEGER,
ADD COLUMN     "safetyEn" TEXT,
ADD COLUMN     "safetyFa" TEXT,
ADD COLUMN     "scheduleJson" JSONB,
ADD COLUMN     "videoUrl" TEXT,
ADD COLUMN     "whyWorksEn" TEXT,
ADD COLUMN     "whyWorksFa" TEXT;

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "group" TEXT;

-- CreateIndex
CREATE INDEX "Article_seriesName_idx" ON "Article"("seriesName");

-- CreateIndex
CREATE INDEX "Tag_group_idx" ON "Tag"("group");
