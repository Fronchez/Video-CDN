ALTER TABLE "Video"
ADD COLUMN "releaseStartText" TEXT,
ADD COLUMN "contentType" TEXT,
ADD COLUMN "ageRestriction" TEXT,
ADD COLUMN "producersJson" JSONB,
ADD COLUMN "operatorsJson" JSONB,
ADD COLUMN "composersJson" JSONB,
ADD COLUMN "artistsJson" JSONB,
ADD COLUMN "editorsJson" JSONB;
