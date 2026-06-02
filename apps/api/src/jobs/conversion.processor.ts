import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConversionStatus, MatchConfidence, Platform } from '@prisma/client';
import type { Job, Queue } from 'bullmq';
import { createHash } from 'crypto';
import type { SourceMediaItem, TargetCandidate } from '../common/media.types';
import { MatchingService } from '../matching/matching.service';
import { removeNoiseTerms } from '../matching/text-normalizer';
import { PrismaService } from '../prisma/prisma.service';
import { SpotifyService } from '../spotify/spotify.service';
import { YoutubeService } from '../youtube/youtube.service';
import { CONVERSION_QUEUE } from './jobs.service';

@Processor(CONVERSION_QUEUE)
export class ConversionProcessor extends WorkerHost {
  private readonly logger = new Logger(ConversionProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly spotifyService: SpotifyService,
    private readonly youtubeService: YoutubeService,
    private readonly matchingService: MatchingService,
    @InjectQueue(CONVERSION_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async process(job: Job<{ conversionJobId: string }>) {
    await this.processConversion(job);
  }

  async processConversion(job: Job<{ conversionJobId: string }>) {
    const conversionJobId = job.data.conversionJobId;
    const conversion = await this.prisma.conversionJob.findUnique({
      where: { id: conversionJobId },
    });
    if (!conversion) {
      this.logger.warn(`Conversion job ${conversionJobId} was not found`);
      return;
    }

    try {
      await this.prisma.conversionJob.update({
        where: { id: conversion.id },
        data: { status: ConversionStatus.PROCESSING, errorMessage: null },
      });

      const sourceItems = await this.getSourceItems(
        conversion.userId,
        conversion.sourcePlatform,
        conversion.sourcePlaylistId,
      );

      await this.prisma.conversionJob.update({
        where: { id: conversion.id },
        data: { totalItems: sourceItems.length },
      });

      const counts = {
        highConfidence: conversion.highConfidence,
        mediumConfidence: conversion.mediumConfidence,
        lowConfidence: conversion.lowConfidence,
        noMatch: conversion.noMatch,
      };
      const existingItems = await this.prisma.conversionItem.findMany({
        where: { conversionJobId: conversion.id },
        select: { sourceExternalId: true },
      });
      const processedExternalIds = new Set(existingItems.map((item) => item.sourceExternalId));

      for (const [index, source] of sourceItems.entries()) {
        if (processedExternalIds.has(source.externalId)) {
          continue;
        }
        const cached = await this.findCachedMatch(source, conversion.targetPlatform);
        let scored: Array<{
          candidate: TargetCandidate;
          result: { score: number; confidence: MatchConfidence; reasons: string[] };
          fromCache?: boolean;
        }>;
        if (cached) {
          scored = [cached];
        } else {
          if (conversion.targetPlatform === Platform.YOUTUBE && index > 0) {
            await this.delay(this.youtubeSearchDelayMs());
          }
          const candidates = await this.searchCandidates(
            conversion.userId,
            conversion.targetPlatform,
            source,
          );
          scored = candidates
            .map((candidate) => ({
              candidate,
              result: this.matchingService.calculateMatchScore(source, candidate),
            }))
            .sort((a, b) => b.result.score - a.result.score);
        }
        const best = scored[0];
        const confidence = best?.result.confidence ?? MatchConfidence.NONE;
        const item = await this.prisma.conversionItem.create({
          data: {
            conversionJobId: conversion.id,
            sourceExternalId: source.externalId,
            sourceTitle: source.title,
            sourceArtist: source.artist,
            sourceAlbum: source.album,
            sourceDurationMs: source.durationMs,
            selectedTargetId: best?.candidate.externalId,
            selectedTargetTitle: best?.candidate.title,
            selectedTargetUrl: best?.candidate.url,
            matchScore: best?.result.score,
            confidence,
            needsReview: this.matchingService.needsReview(confidence),
          },
        });

        for (const scoredCandidate of scored.slice(0, 5)) {
          await this.prisma.matchCandidate.create({
            data: {
              conversionItemId: item.id,
              targetExternalId: scoredCandidate.candidate.externalId,
              targetTitle: scoredCandidate.candidate.title,
              targetArtist: scoredCandidate.candidate.artist,
              targetDurationMs: scoredCandidate.candidate.durationMs,
              targetUrl: scoredCandidate.candidate.url,
              score: scoredCandidate.result.score,
              reasons: scoredCandidate.result.reasons,
              rawPayload: scoredCandidate.candidate.rawPayload as object,
            },
          });
        }
        if (
          (best && !best.fromCache && best.result.confidence === MatchConfidence.HIGH) ||
          best.result.confidence === MatchConfidence.MEDIUM
        ) {
          await this.storeCachedMatch(
            source,
            conversion.targetPlatform,
            best.candidate,
            best.result,
          );
        }

        if (confidence === MatchConfidence.HIGH) {
          counts.highConfidence += 1;
        } else if (confidence === MatchConfidence.MEDIUM) {
          counts.mediumConfidence += 1;
        } else if (confidence === MatchConfidence.LOW) {
          counts.lowConfidence += 1;
        } else {
          counts.noMatch += 1;
        }

        await this.prisma.conversionJob.update({
          where: { id: conversion.id },
          data: {
            processedItems: Math.min(
              sourceItems.length,
              counts.highConfidence +
                counts.mediumConfidence +
                counts.lowConfidence +
                counts.noMatch,
            ),
            ...counts,
          },
        });
      }

      const status =
        counts.lowConfidence > 0 || counts.noMatch > 0
          ? ConversionStatus.NEEDS_REVIEW
          : ConversionStatus.READY_TO_CONFIRM;
      await this.prisma.conversionJob.update({
        where: { id: conversion.id },
        data: { status },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown conversion error';
      if (this.isRateLimitError(message)) {
        const delayMs = this.youtubeRateLimitRetryMs();
        this.logger.warn(`Rate limit hit for ${conversion.id}. Retrying in ${delayMs}ms.`);
        await this.prisma.conversionJob.update({
          where: { id: conversion.id },
          data: {
            status: ConversionStatus.PENDING,
            errorMessage: `Waiting for YouTube quota retry: ${message}`,
          },
        });
        await this.queue.add(
          'process-conversion',
          { conversionJobId: conversion.id },
          {
            delay: delayMs,
            attempts: 2,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: 100,
            removeOnFail: 100,
          },
        );
        return;
      }
      this.logger.error(message);
      await this.prisma.conversionJob.update({
        where: { id: conversion.id },
        data: { status: ConversionStatus.FAILED, errorMessage: message },
      });
    }
  }

  private async getSourceItems(userId: string, platform: Platform, playlistId: string) {
    if (platform === Platform.SPOTIFY && playlistId.startsWith('public:spotify:')) {
      const publicSource = this.parsePublicSpotifySourceId(playlistId);
      const tracks = await this.spotifyService.getPublicPlaylistTracks(publicSource.playlistId);
      if (!publicSource.selectedTrackIds.size) {
        return tracks;
      }
      return tracks.filter((track) => publicSource.selectedTrackIds.has(track.externalId));
    }
    if (platform === Platform.YOUTUBE && playlistId.startsWith('public:youtube:')) {
      const publicSource = this.parsePublicYoutubeSourceId(playlistId);
      const tracks = await this.youtubeService.getPublicPlaylistItems(publicSource.playlistId);
      if (!publicSource.selectedTrackIds.size) {
        return tracks;
      }
      return tracks.filter((track) => publicSource.selectedTrackIds.has(track.externalId));
    }
    return platform === Platform.SPOTIFY
      ? this.spotifyService.getPlaylistTracks(userId, playlistId)
      : this.youtubeService.getPlaylistItems(userId, playlistId);
  }

  private parsePublicSpotifySourceId(value: string) {
    const withoutPrefix = value.replace('public:spotify:', '');
    const [playlistId, selected] = withoutPrefix.split(':tracks:');
    return {
      playlistId,
      selectedTrackIds: new Set((selected ?? '').split(',').filter(Boolean)),
    };
  }

  private parsePublicYoutubeSourceId(value: string) {
    const withoutPrefix = value.replace('public:youtube:', '');
    const [playlistId, selected] = withoutPrefix.split(':tracks:');
    return {
      playlistId,
      selectedTrackIds: new Set((selected ?? '').split(',').filter(Boolean)),
    };
  }

  private async searchCandidates(
    userId: string,
    platform: Platform,
    source: SourceMediaItem,
  ): Promise<TargetCandidate[]> {
    const query = [source.title, source.artist].filter(Boolean).join(' ');
    return platform === Platform.SPOTIFY
      ? this.spotifyService.searchTracks(userId, query)
      : this.youtubeService.searchVideos(userId, query);
  }

  private youtubeSearchDelayMs() {
    const value = Number(process.env.YOUTUBE_SEARCH_DELAY_MS ?? 6500);
    return Number.isFinite(value) && value >= 0 ? value : 6500;
  }

  private delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private youtubeRateLimitRetryMs() {
    const value = Number(process.env.YOUTUBE_RATE_LIMIT_RETRY_MS ?? 70_000);
    return Number.isFinite(value) && value >= 10_000 ? value : 70_000;
  }

  private isRateLimitError(message: string) {
    return (
      message.includes('YouTube API 429') ||
      message.includes('rateLimitExceeded') ||
      message.includes('RATE_LIMIT_EXCEEDED') ||
      message.includes('RESOURCE_EXHAUSTED')
    );
  }

  private fingerprint(source: SourceMediaItem) {
    const normalized = [
      removeNoiseTerms(source.title),
      removeNoiseTerms(source.artist),
      source.durationMs ?? '',
    ]
      .filter(Boolean)
      .join('|');
    return createHash('sha256').update(normalized).digest('hex');
  }

  private async findCachedMatch(source: SourceMediaItem, targetPlatform: Platform) {
    const cached = await this.prisma.mediaMatchCache.findUnique({
      where: {
        sourcePlatform_sourceFingerprint_targetPlatform: {
          sourcePlatform: source.platform,
          sourceFingerprint: this.fingerprint(source),
          targetPlatform,
        },
      },
    });
    if (!cached) {
      return null;
    }
    await this.prisma.mediaMatchCache.update({
      where: { id: cached.id },
      data: { hitCount: { increment: 1 } },
    });
    return {
      candidate: {
        platform: cached.targetPlatform,
        externalId: cached.targetExternalId,
        title: cached.targetTitle,
        artist: cached.targetArtist ?? undefined,
        durationMs: cached.targetDurationMs ?? undefined,
        url: cached.targetUrl ?? undefined,
      },
      result: {
        score: cached.score,
        confidence: cached.confidence,
        reasons: Array.isArray(cached.reasons) ? (cached.reasons as string[]) : ['cached match'],
      },
      fromCache: true,
    };
  }

  private async storeCachedMatch(
    source: SourceMediaItem,
    targetPlatform: Platform,
    candidate: TargetCandidate,
    result: { score: number; confidence: MatchConfidence; reasons: string[] },
  ) {
    await this.prisma.mediaMatchCache.upsert({
      where: {
        sourcePlatform_sourceFingerprint_targetPlatform: {
          sourcePlatform: source.platform,
          sourceFingerprint: this.fingerprint(source),
          targetPlatform,
        },
      },
      update: {
        sourceExternalId: source.externalId,
        sourceTitle: source.title,
        sourceArtist: source.artist,
        targetExternalId: candidate.externalId,
        targetTitle: candidate.title,
        targetArtist: candidate.artist,
        targetDurationMs: candidate.durationMs,
        targetUrl: candidate.url,
        score: result.score,
        confidence: result.confidence,
        reasons: result.reasons,
      },
      create: {
        sourcePlatform: source.platform,
        sourceExternalId: source.externalId,
        sourceFingerprint: this.fingerprint(source),
        sourceTitle: source.title,
        sourceArtist: source.artist,
        targetPlatform,
        targetExternalId: candidate.externalId,
        targetTitle: candidate.title,
        targetArtist: candidate.artist,
        targetDurationMs: candidate.durationMs,
        targetUrl: candidate.url,
        score: result.score,
        confidence: result.confidence,
        reasons: result.reasons,
      },
    });
  }
}
