import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConversionStatus, Platform } from '@prisma/client';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { SpotifyService } from '../spotify/spotify.service';
import { YoutubeService } from '../youtube/youtube.service';
import { CreateConversionDto } from './dto/create-conversion.dto';
import { CreatePublicSpotifyConversionDto } from './dto/create-public-spotify-conversion.dto';
import { CreatePublicYoutubeConversionDto } from './dto/create-public-youtube-conversion.dto';
import { UpdateConversionItemDto } from './dto/update-conversion-item.dto';

@Injectable()
export class ConversionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobsService: JobsService,
    private readonly spotifyService: SpotifyService,
    private readonly youtubeService: YoutubeService,
  ) {}

  async create(userId: string, dto: CreateConversionDto) {
    if (dto.sourcePlatform === dto.targetPlatform) {
      throw new BadRequestException('sourcePlatform and targetPlatform must be different');
    }
    const sourcePlaylistId = this.normalizeExternalPlaylistId(
      dto.sourcePlatform,
      dto.sourcePlaylistId,
    );
    const user = await this.ensureUser(userId);
    await this.ensureAccounts(user.id, dto.sourcePlatform, dto.targetPlatform);
    const conversion = await this.prisma.conversionJob.create({
      data: {
        userId: user.id,
        sourcePlatform: dto.sourcePlatform,
        targetPlatform: dto.targetPlatform,
        sourcePlaylistId,
        targetPlaylistName: dto.targetPlaylistName,
        status: ConversionStatus.PENDING,
      },
    });
    await this.jobsService.enqueueConversion(conversion.id);
    return conversion;
  }

  async createPublicSpotifyToYoutube(userId: string, dto: CreatePublicSpotifyConversionDto) {
    const user = await this.ensureUser(userId);
    await this.ensureTargetAccount(user.id, Platform.YOUTUBE);
    const sourcePlaylistId = this.normalizeExternalPlaylistId(Platform.SPOTIFY, dto.sourceUrl);
    const selectedTrackIds = [...new Set(dto.selectedTrackIds ?? [])].filter(Boolean);
    const conversion = await this.prisma.conversionJob.create({
      data: {
        userId: user.id,
        sourcePlatform: Platform.SPOTIFY,
        targetPlatform: Platform.YOUTUBE,
        sourcePlaylistId: this.publicSpotifySourceId(sourcePlaylistId, selectedTrackIds),
        targetPlaylistName: dto.targetPlaylistName,
        status: ConversionStatus.PENDING,
      },
    });
    await this.jobsService.enqueueConversion(conversion.id);
    return conversion;
  }

  async previewPublicSpotifyPlaylist(sourceUrl: string) {
    const sourcePlaylistId = this.normalizeExternalPlaylistId(Platform.SPOTIFY, sourceUrl);
    return this.spotifyService.getPublicPlaylistPreview(sourcePlaylistId);
  }

  async createPublicYoutubeToSpotify(userId: string, dto: CreatePublicYoutubeConversionDto) {
    const user = await this.ensureUser(userId);
    await this.ensureTargetAccount(user.id, Platform.SPOTIFY);
    const sourcePlaylistId = this.normalizeExternalPlaylistId(Platform.YOUTUBE, dto.sourceUrl);
    const selectedTrackIds = [...new Set(dto.selectedTrackIds ?? [])].filter(Boolean);
    const conversion = await this.prisma.conversionJob.create({
      data: {
        userId: user.id,
        sourcePlatform: Platform.YOUTUBE,
        targetPlatform: Platform.SPOTIFY,
        sourcePlaylistId: this.publicYoutubeSourceId(sourcePlaylistId, selectedTrackIds),
        targetPlaylistName: dto.targetPlaylistName,
        status: ConversionStatus.PENDING,
      },
    });
    await this.jobsService.enqueueConversion(conversion.id);
    return conversion;
  }

  async previewPublicYoutubePlaylist(sourceUrl: string) {
    const sourcePlaylistId = this.normalizeExternalPlaylistId(Platform.YOUTUBE, sourceUrl);
    return this.youtubeService.getPublicPlaylistPreview(sourcePlaylistId);
  }

  async list(userId: string) {
    const user = await this.ensureUser(userId);
    return this.prisma.conversionJob.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getById(userId: string, id: string) {
    const user = await this.ensureUser(userId);
    const conversion = await this.prisma.conversionJob.findFirst({
      where: { id, userId: user.id },
    });
    if (!conversion) {
      throw new NotFoundException('Conversion job not found');
    }
    return conversion;
  }

  async getItems(userId: string, id: string) {
    const conversion = await this.getById(userId, id);
    return this.prisma.conversionItem.findMany({
      where: { conversionJobId: conversion.id },
      include: { candidates: { orderBy: { score: 'desc' } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async updateItem(userId: string, id: string, itemId: string, dto: UpdateConversionItemDto) {
    await this.getById(userId, id);
    const item = await this.prisma.conversionItem.findFirst({
      where: { id: itemId, conversionJobId: id },
    });
    if (!item) {
      throw new NotFoundException('Conversion item not found');
    }
    return this.prisma.conversionItem.update({
      where: { id: itemId },
      data: {
        ...dto,
        needsReview: dto.ignored || dto.selectedTargetId ? false : item.needsReview,
      },
    });
  }

  async confirm(userId: string, id: string) {
    const conversion = await this.getById(userId, id);
    const confirmableStatuses: ConversionStatus[] = [
      ConversionStatus.READY_TO_CONFIRM,
      ConversionStatus.NEEDS_REVIEW,
    ];
    if (!confirmableStatuses.includes(conversion.status)) {
      throw new BadRequestException('Conversion is not ready to confirm');
    }

    const items = await this.prisma.conversionItem.findMany({
      where: { conversionJobId: conversion.id, ignored: false },
      include: { candidates: { orderBy: { score: 'desc' } } },
    });
    await this.prisma.conversionJob.update({
      where: { id },
      data: { status: ConversionStatus.CREATING_PLAYLIST },
    });

    const selectedTargetIds = items
      .map((item) => item.selectedTargetId ?? item.candidates[0]?.targetExternalId)
      .filter((targetId): targetId is string => Boolean(targetId));
    let targetPlaylistId: string;
    if (conversion.targetPlatform === Platform.SPOTIFY) {
      targetPlaylistId = await this.spotifyService.createPlaylist(
        conversion.userId,
        conversion.targetPlaylistName,
        'Created by SoulBridge',
      );
      await this.spotifyService.addTracksToPlaylist(
        conversion.userId,
        targetPlaylistId,
        selectedTargetIds,
      );
    } else {
      targetPlaylistId = await this.youtubeService.createPlaylist(
        conversion.userId,
        conversion.targetPlaylistName,
        'Created by SoulBridge',
      );
      for (const targetId of selectedTargetIds) {
        await this.youtubeService.addVideoToPlaylist(conversion.userId, targetPlaylistId, targetId);
      }
    }

    return this.prisma.conversionJob.update({
      where: { id },
      data: {
        status: ConversionStatus.COMPLETED,
        targetPlaylistId,
      },
    });
  }

  async retry(userId: string, id: string) {
    const conversion = await this.getById(userId, id);
    const retryableStatuses: ConversionStatus[] = [
      ConversionStatus.FAILED,
      ConversionStatus.PENDING,
    ];
    if (!retryableStatuses.includes(conversion.status)) {
      throw new BadRequestException('Only failed or pending conversions can be retried');
    }
    const updated = await this.prisma.conversionJob.update({
      where: { id },
      data: {
        status: ConversionStatus.PENDING,
        errorMessage: null,
      },
    });
    await this.jobsService.enqueueConversion(id);
    return updated;
  }

  private async ensureUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new BadRequestException('User not found');
    }
    return user;
  }

  private async ensureAccounts(userId: string, sourcePlatform: Platform, targetPlatform: Platform) {
    if (process.env.MOCK_EXTERNAL_APIS !== 'false') {
      return;
    }
    const accounts = await this.prisma.connectedAccount.findMany({
      where: { userId, platform: { in: [sourcePlatform, targetPlatform] } },
    });
    const connected = new Set(accounts.map((account) => account.platform));
    if (!connected.has(sourcePlatform) || !connected.has(targetPlatform)) {
      throw new BadRequestException('User must connect both source and destination accounts');
    }
  }

  private async ensureTargetAccount(userId: string, targetPlatform: Platform) {
    if (process.env.MOCK_EXTERNAL_APIS !== 'false') {
      return;
    }
    const account = await this.prisma.connectedAccount.findUnique({
      where: { userId_platform: { userId, platform: targetPlatform } },
    });
    if (!account) {
      throw new BadRequestException(`User must connect ${targetPlatform} before converting`);
    }
  }

  private normalizeExternalPlaylistId(platform: Platform, value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      throw new BadRequestException('sourcePlaylistId is required');
    }
    if (platform === Platform.SPOTIFY) {
      const match = trimmed.match(/playlist\/([A-Za-z0-9]+)/);
      return match?.[1] ?? trimmed.split('?')[0];
    }
    if (platform === Platform.YOUTUBE) {
      try {
        const url = new URL(trimmed);
        return url.searchParams.get('list') ?? trimmed.split('?')[0];
      } catch {
        return trimmed.split('?')[0];
      }
    }
    return trimmed;
  }

  private publicSpotifySourceId(playlistId: string, selectedTrackIds: string[]) {
    if (!selectedTrackIds.length) {
      return `public:spotify:${playlistId}`;
    }
    return `public:spotify:${playlistId}:tracks:${selectedTrackIds.join(',')}`;
  }

  private publicYoutubeSourceId(playlistId: string, selectedTrackIds: string[]) {
    if (!selectedTrackIds.length) {
      return `public:youtube:${playlistId}`;
    }
    return `public:youtube:${playlistId}:tracks:${selectedTrackIds.join(',')}`;
  }
}
