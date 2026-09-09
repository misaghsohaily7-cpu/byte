-- AlterTable
ALTER TABLE "FormulaItem" ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'g';

-- AlterTable
ALTER TABLE "RecipeVariation" ADD COLUMN     "measureMode" TEXT NOT NULL DEFAULT 'bakers',
ADD COLUMN     "ratioLabel" TEXT;
