ALTER TABLE "Video"
ADD COLUMN "originalTitle" TEXT,
ADD COLUMN "releaseYear" INTEGER,
ADD COLUMN "productionStatus" TEXT,
ADD COLUMN "ageRating" TEXT,
ADD COLUMN "kinopoiskId" TEXT,
ADD COLUMN "imdbId" TEXT,
ADD COLUMN "shikimoriId" TEXT,
ADD COLUMN "worldArtId" TEXT,
ADD COLUMN "mdlId" TEXT,
ADD COLUMN "countriesJson" JSONB,
ADD COLUMN "genresJson" JSONB,
ADD COLUMN "actorsJson" JSONB,
ADD COLUMN "directorsJson" JSONB,
ADD COLUMN "writersJson" JSONB,
ADD COLUMN "studiosJson" JSONB,
ADD COLUMN "metadataSource" TEXT,
ADD COLUMN "metadataImportedAt" TIMESTAMP(3);

CREATE INDEX "Video_kinopoiskId_idx" ON "Video"("kinopoiskId");
CREATE INDEX "Video_imdbId_idx" ON "Video"("imdbId");
CREATE INDEX "Video_shikimoriId_idx" ON "Video"("shikimoriId");
CREATE INDEX "Video_worldArtId_idx" ON "Video"("worldArtId");
CREATE INDEX "Video_mdlId_idx" ON "Video"("mdlId");
