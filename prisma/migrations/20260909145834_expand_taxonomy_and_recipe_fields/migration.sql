/*
  Warnings:

  - You are about to alter the column `parentId` on the `Category` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(30)`.

*/
-- DropForeignKey
ALTER TABLE "Category" DROP CONSTRAINT "Category_parentId_fkey";

-- AlterTable
ALTER TABLE "Category" ALTER COLUMN "parentId" SET DATA TYPE VARCHAR(30);

-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN     "caloriesPer100g" DOUBLE PRECISION,
ADD COLUMN     "carbsPer100g" DOUBLE PRECISION,
ADD COLUMN     "fatPer100g" DOUBLE PRECISION,
ADD COLUMN     "fiberPer100g" DOUBLE PRECISION,
ADD COLUMN     "proteinPer100g" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN     "equipmentJson" JSONB,
ADD COLUMN     "nutritionJson" JSONB,
ADD COLUMN     "servings" INTEGER NOT NULL DEFAULT 4,
ADD COLUMN     "tipsJson" JSONB;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
