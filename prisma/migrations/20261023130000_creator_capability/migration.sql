-- Creator profile/access is independent from the account's staff role.
ALTER TABLE "User"
ADD COLUMN "creatorEnabled" BOOLEAN NOT NULL DEFAULT false;

-- Preserve every existing influencer's creator identity and creator data,
-- while returning their base account role to a regular user.
UPDATE "User"
SET "creatorEnabled" = true,
    "role" = 'user',
    "sessionVersion" = "sessionVersion" + 1
WHERE "role" = 'influencer';
