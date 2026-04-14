-- AlterTable
ALTER TABLE "User"
ADD COLUMN "username" TEXT;

-- CreateTable
CREATE TABLE "UserProfileSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "copyCodeWidth" TEXT NOT NULL DEFAULT '960',
    "copyCodeHeight" TEXT NOT NULL DEFAULT '540',
    "singleLinkTemplate" TEXT,
    "bulkLinkTemplate" TEXT,
    "playerTitleEnabled" BOOLEAN NOT NULL DEFAULT true,
    "playerViewsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "playerShareEnabled" BOOLEAN NOT NULL DEFAULT true,
    "playerKinopoiskEnabled" BOOLEAN NOT NULL DEFAULT false,
    "playerImdbEnabled" BOOLEAN NOT NULL DEFAULT false,
    "playerWorldArtEnabled" BOOLEAN NOT NULL DEFAULT false,
    "playerShikimoriEnabled" BOOLEAN NOT NULL DEFAULT false,
    "socialTitleEnabled" BOOLEAN NOT NULL DEFAULT true,
    "socialViewsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "socialShareEnabled" BOOLEAN NOT NULL DEFAULT true,
    "socialKinopoiskEnabled" BOOLEAN NOT NULL DEFAULT false,
    "socialImdbEnabled" BOOLEAN NOT NULL DEFAULT false,
    "socialWorldArtEnabled" BOOLEAN NOT NULL DEFAULT false,
    "socialShikimoriEnabled" BOOLEAN NOT NULL DEFAULT false,
    "socialGroupName" TEXT,
    "socialGroupUrl" TEXT,
    "socialImageUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProfileSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSite" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "copyOnlyLink" BOOLEAN NOT NULL DEFAULT false,
    "pageLinkEnabled" BOOLEAN NOT NULL DEFAULT true,
    "playerPrimaryColor" TEXT,
    "playerLogoText" TEXT,
    "customCssUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "UserProfileSettings_userId_key" ON "UserProfileSettings"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSite_userId_domain_key" ON "UserSite"("userId", "domain");

-- CreateIndex
CREATE INDEX "UserSite_userId_sortOrder_idx" ON "UserSite"("userId", "sortOrder");

-- AddForeignKey
ALTER TABLE "UserProfileSettings" ADD CONSTRAINT "UserProfileSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSite" ADD CONSTRAINT "UserSite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
