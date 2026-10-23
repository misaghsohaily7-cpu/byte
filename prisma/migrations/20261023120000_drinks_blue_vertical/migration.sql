-- Move the drinks vertical to its dedicated blue palette token.
-- Application projections already normalize older rows; this keeps the
-- stored taxonomy consistent for direct consumers too.
UPDATE "Vertical"
SET "color" = 'blue', "updatedAt" = NOW()
WHERE "id" = 'drinks' AND "color" <> 'blue';
