ALTER TABLE "User"
  ADD COLUMN "googleLinkPendingExpires" TIMESTAMP(3),
  ADD COLUMN "googleLinkPendingVersion" INTEGER;

CREATE TABLE "UserIdentity" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerAccountId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserIdentity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserIdentity_provider_providerAccountId_key"
  ON "UserIdentity"("provider", "providerAccountId");
CREATE UNIQUE INDEX "UserIdentity_provider_userId_key"
  ON "UserIdentity"("provider", "userId");
CREATE INDEX "UserIdentity_userId_createdAt_idx"
  ON "UserIdentity"("userId", "createdAt");

ALTER TABLE "UserIdentity" ADD CONSTRAINT "UserIdentity_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
