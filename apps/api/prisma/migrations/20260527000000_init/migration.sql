CREATE TYPE "Platform" AS ENUM ('SPOTIFY', 'YOUTUBE');
CREATE TYPE "ConversionStatus" AS ENUM ('PENDING', 'PROCESSING', 'NEEDS_REVIEW', 'READY_TO_CONFIRM', 'CREATING_PLAYLIST', 'COMPLETED', 'FAILED');
CREATE TYPE "MatchConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW', 'NONE');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "email" TEXT,
  "displayName" TEXT,
  "avatarUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConnectedAccount" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "platform" "Platform" NOT NULL,
  "providerUserId" TEXT,
  "displayName" TEXT,
  "email" TEXT,
  "avatarUrl" TEXT,
  "accessTokenEncrypted" TEXT NOT NULL,
  "refreshTokenEncrypted" TEXT,
  "expiresAt" TIMESTAMP(3),
  "scopes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ConnectedAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConversionJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sourcePlatform" "Platform" NOT NULL,
  "targetPlatform" "Platform" NOT NULL,
  "sourcePlaylistId" TEXT NOT NULL,
  "sourcePlaylistName" TEXT,
  "targetPlaylistName" TEXT NOT NULL,
  "targetPlaylistId" TEXT,
  "status" "ConversionStatus" NOT NULL DEFAULT 'PENDING',
  "errorMessage" TEXT,
  "totalItems" INTEGER NOT NULL DEFAULT 0,
  "processedItems" INTEGER NOT NULL DEFAULT 0,
  "highConfidence" INTEGER NOT NULL DEFAULT 0,
  "mediumConfidence" INTEGER NOT NULL DEFAULT 0,
  "lowConfidence" INTEGER NOT NULL DEFAULT 0,
  "noMatch" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ConversionJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConversionItem" (
  "id" TEXT NOT NULL,
  "conversionJobId" TEXT NOT NULL,
  "sourceExternalId" TEXT NOT NULL,
  "sourceTitle" TEXT NOT NULL,
  "sourceArtist" TEXT,
  "sourceAlbum" TEXT,
  "sourceDurationMs" INTEGER,
  "selectedTargetId" TEXT,
  "selectedTargetTitle" TEXT,
  "selectedTargetUrl" TEXT,
  "matchScore" DOUBLE PRECISION,
  "confidence" "MatchConfidence" NOT NULL DEFAULT 'NONE',
  "needsReview" BOOLEAN NOT NULL DEFAULT false,
  "ignored" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ConversionItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MatchCandidate" (
  "id" TEXT NOT NULL,
  "conversionItemId" TEXT NOT NULL,
  "targetExternalId" TEXT NOT NULL,
  "targetTitle" TEXT NOT NULL,
  "targetArtist" TEXT,
  "targetDurationMs" INTEGER,
  "targetUrl" TEXT,
  "score" DOUBLE PRECISION NOT NULL,
  "reasons" JSONB,
  "rawPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MatchCandidate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "ConnectedAccount_userId_platform_key" ON "ConnectedAccount"("userId", "platform");
ALTER TABLE "ConnectedAccount" ADD CONSTRAINT "ConnectedAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversionJob" ADD CONSTRAINT "ConversionJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversionItem" ADD CONSTRAINT "ConversionItem_conversionJobId_fkey" FOREIGN KEY ("conversionJobId") REFERENCES "ConversionJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchCandidate" ADD CONSTRAINT "MatchCandidate_conversionItemId_fkey" FOREIGN KEY ("conversionItemId") REFERENCES "ConversionItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
