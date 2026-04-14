CREATE TABLE "PrerollEvent" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "adSlot" INTEGER NOT NULL,
    "eventType" TEXT NOT NULL,
    "visitorKey" TEXT NOT NULL,
    "ipAddress" TEXT,
    "referrer" TEXT,
    "site" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrerollEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PrerollEvent_videoId_createdAt_idx" ON "PrerollEvent"("videoId", "createdAt");
CREATE INDEX "PrerollEvent_eventType_createdAt_idx" ON "PrerollEvent"("eventType", "createdAt");
CREATE INDEX "PrerollEvent_adSlot_eventType_createdAt_idx" ON "PrerollEvent"("adSlot", "eventType", "createdAt");
CREATE INDEX "PrerollEvent_visitorKey_eventType_createdAt_idx" ON "PrerollEvent"("visitorKey", "eventType", "createdAt");

ALTER TABLE "PrerollEvent"
ADD CONSTRAINT "PrerollEvent_videoId_fkey"
FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;
