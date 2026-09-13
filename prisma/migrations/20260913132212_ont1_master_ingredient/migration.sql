-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN     "defaultGroupJson" JSONB,
ADD COLUMN     "densityGperMl" DOUBLE PRECISION,
ADD COLUMN     "foodonId" TEXT,
ADD COLUMN     "gtin" TEXT;

-- AlterTable
ALTER TABLE "Vertical" ADD COLUMN     "subtitleEn" TEXT,
ADD COLUMN     "subtitleFa" TEXT;

-- CreateTable
CREATE TABLE "_IngredientToVertical" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_IngredientToVertical_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_IngredientToTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_IngredientToTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_IngredientToVertical_B_index" ON "_IngredientToVertical"("B");

-- CreateIndex
CREATE INDEX "_IngredientToTag_B_index" ON "_IngredientToTag"("B");

-- AddForeignKey
ALTER TABLE "_IngredientToVertical" ADD CONSTRAINT "_IngredientToVertical_A_fkey" FOREIGN KEY ("A") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_IngredientToVertical" ADD CONSTRAINT "_IngredientToVertical_B_fkey" FOREIGN KEY ("B") REFERENCES "Vertical"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_IngredientToTag" ADD CONSTRAINT "_IngredientToTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_IngredientToTag" ADD CONSTRAINT "_IngredientToTag_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
