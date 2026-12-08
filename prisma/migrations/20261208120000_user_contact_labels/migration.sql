-- Optional names for extra phone numbers and bank cards.
ALTER TABLE "User" ADD COLUMN "phoneLabels" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "User" ADD COLUMN "cardLabels" JSONB NOT NULL DEFAULT '{}';
