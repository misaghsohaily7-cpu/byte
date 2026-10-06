-- I4 ANALYTICS — privacy-respecting page views. Additive (no data loss).
-- PageView = raw events (no PII: IP is hashed + never stored); PageViewDaily
-- = durable rollup written by scripts/aggregate-analytics.mjs.

-- CreateTable
CREATE TABLE "PageView" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "hour" INTEGER NOT NULL,
    "referrer" TEXT,
    "sessionHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageViewDaily" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER NOT NULL,
    "uniqueVisitors" INTEGER NOT NULL,
    "topReferrers" JSONB NOT NULL,

    CONSTRAINT "PageViewDaily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PageView_entityType_entityId_date_idx" ON "PageView"("entityType", "entityId", "date");

-- CreateIndex
CREATE INDEX "PageView_entityId_date_idx" ON "PageView"("entityId", "date");

-- CreateIndex
CREATE INDEX "PageView_date_idx" ON "PageView"("date");

-- CreateIndex
CREATE INDEX "PageViewDaily_entityId_date_idx" ON "PageViewDaily"("entityId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "PageViewDaily_entityType_entityId_date_key" ON "PageViewDaily"("entityType", "entityId", "date");
