-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN     "brewParamsJson" JSONB,
ADD COLUMN     "serveParamsJson" JSONB,
ADD COLUMN     "substitutionsJson" JSONB,
ADD COLUMN     "tempGuideJson" JSONB,
ADD COLUMN     "troubleshootingJson" JSONB;
