CREATE TABLE "MediaMatchCache" (
  "id" TEXT NOT NULL,
  "sourcePlatform" "Platform" NOT NULL,
  "sourceExternalId" TEXT,
  "sourceFingerprint" TEXT NOT NULL,
  "sourceTitle" TEXT NOT NULL,
  "sourceArtist" TEXT,
  "targetPlatform" "Platform" NOT NULL,
  "targetExternalId" TEXT NOT NULL,
  "targetTitle" TEXT NOT NULL,
  "targetArtist" TEXT,
  "targetDurationMs" INTEGER,
  "targetUrl" TEXT,
  "score" DOUBLE PRECISION NOT NULL,
  "confidence" "MatchConfidence" NOT NULL,
  "reasons" JSONB,
  "hitCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MediaMatchCache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MediaMatchCache_sourcePlatform_sourceFingerprint_targetPlatform_key" ON "MediaMatchCache"("sourcePlatform", "sourceFingerprint", "targetPlatform");
CREATE INDEX "MediaMatchCache_sourcePlatform_sourceExternalId_targetPlatform_idx" ON "MediaMatchCache"("sourcePlatform", "sourceExternalId", "targetPlatform");
