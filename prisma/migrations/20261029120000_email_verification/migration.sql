ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "emailVerificationJti" TEXT,
  ADD COLUMN "emailVerificationExpires" TIMESTAMP(3);

-- Preserve access for accounts that predate the verification requirement.
UPDATE "User" SET "emailVerifiedAt" = "createdAt" WHERE "emailVerifiedAt" IS NULL;
