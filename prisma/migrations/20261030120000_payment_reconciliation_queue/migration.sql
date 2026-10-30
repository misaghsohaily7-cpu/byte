-- Persist a bounded, observable retry schedule for indeterminate payments.
ALTER TABLE "Payment"
  ADD COLUMN "reconciliationAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "reconciliationLastAttemptAt" TIMESTAMP(3),
  ADD COLUMN "reconciliationNextAttemptAt" TIMESTAMP(3),
  ADD COLUMN "reconciliationError" TEXT,
  ADD COLUMN "reconciliationLeaseToken" TEXT,
  ADD COLUMN "reconciliationLeaseUntil" TIMESTAMP(3);

CREATE INDEX "Payment_status_reconciliationNextAttemptAt_idx"
  ON "Payment"("status", "reconciliationNextAttemptAt");
