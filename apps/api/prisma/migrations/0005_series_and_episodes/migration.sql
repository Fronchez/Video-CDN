ALTER TABLE "Video"
ADD COLUMN "parentSeriesId" TEXT,
ADD COLUMN "episodeTitle" TEXT,
ADD COLUMN "isSeriesContainer" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "seasonNumber" INTEGER,
ADD COLUMN "episodeNumber" INTEGER;

ALTER TABLE "Video"
ADD CONSTRAINT "Video_parentSeriesId_fkey"
FOREIGN KEY ("parentSeriesId") REFERENCES "Video"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Video_parentSeriesId_seasonNumber_episodeNumber_idx"
ON "Video"("parentSeriesId", "seasonNumber", "episodeNumber");

CREATE INDEX "Video_isSeriesContainer_idx"
ON "Video"("isSeriesContainer");
