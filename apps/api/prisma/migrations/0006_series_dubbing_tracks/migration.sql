ALTER TABLE "Video"
ADD COLUMN "dubbingLabel" TEXT,
ADD COLUMN "dubbingOrder" INTEGER;

CREATE INDEX "Video_parentSeriesId_seasonNumber_episodeNumber_dubbingOrder_idx"
ON "Video"("parentSeriesId", "seasonNumber", "episodeNumber", "dubbingOrder");
