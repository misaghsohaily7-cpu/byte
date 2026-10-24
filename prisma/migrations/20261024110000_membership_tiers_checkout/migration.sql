-- BYTE Club tiers, immutable order snapshots, scheduling and audit events.
ALTER TABLE "Recipe" ADD COLUMN IF NOT EXISTS "accessLevel" TEXT NOT NULL DEFAULT 'public';
ALTER TABLE "RecipeVariation" ADD COLUMN IF NOT EXISTS "accessLevel" TEXT NOT NULL DEFAULT 'public';
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "accessLevel" TEXT NOT NULL DEFAULT 'public';

-- Previous PRO/Club-only content remains accessible to existing members under Club.
UPDATE "Recipe" SET "accessLevel" = 'club' WHERE "isPro" = true;
UPDATE "RecipeVariation" SET "accessLevel" = 'club' WHERE "isPro" = true;
UPDATE "Article" SET "accessLevel" = 'club' WHERE "isPro" = true;

ALTER TABLE "MembershipPlan" ADD COLUMN IF NOT EXISTS "accessLevel" TEXT NOT NULL DEFAULT 'club';
UPDATE "MembershipPlan" SET "accessLevel" = 'club';

ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "planId" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "planNameFa" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "planNameEn" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "planInterval" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "planAccessLevel" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "periodDays" INTEGER;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "gatewayRef" TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Payment_planId_fkey') THEN
    ALTER TABLE "Payment" ADD CONSTRAINT "Payment_planId_fkey"
      FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "Payment_planId_idx" ON "Payment"("planId");

CREATE TABLE IF NOT EXISTS "MembershipAuditEvent" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "targetUserId" TEXT,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "beforeJson" JSONB,
  "afterJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MembershipAuditEvent_pkey" PRIMARY KEY ("id")
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MembershipAuditEvent_actorId_fkey') THEN
    ALTER TABLE "MembershipAuditEvent" ADD CONSTRAINT "MembershipAuditEvent_actorId_fkey"
      FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "MembershipAuditEvent_createdAt_idx" ON "MembershipAuditEvent"("createdAt");
CREATE INDEX IF NOT EXISTS "MembershipAuditEvent_entityType_entityId_idx" ON "MembershipAuditEvent"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "MembershipAuditEvent_targetUserId_createdAt_idx" ON "MembershipAuditEvent"("targetUserId", "createdAt");

CREATE TABLE IF NOT EXISTS "ClubEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "event" TEXT NOT NULL,
  "tier" TEXT,
  "planId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClubEvent_pkey" PRIMARY KEY ("id")
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ClubEvent_userId_fkey') THEN
    ALTER TABLE "ClubEvent" ADD CONSTRAINT "ClubEvent_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "ClubEvent_event_createdAt_idx" ON "ClubEvent"("event", "createdAt");
CREATE INDEX IF NOT EXISTS "ClubEvent_tier_createdAt_idx" ON "ClubEvent"("tier", "createdAt");

-- Plan table amounts created after this migration are stored in Toman (IRT).
ALTER TABLE "MembershipPlan" ALTER COLUMN "currency" SET DEFAULT 'IRT';
ALTER TABLE "Payment" ALTER COLUMN "currency" SET DEFAULT 'IRT';
