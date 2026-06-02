import { BadRequestException } from '@nestjs/common';
import { ConversionStatus, Platform } from '@prisma/client';
import { ConversionsService } from './conversions.service';

describe('ConversionsService', () => {
  const prisma = {
    user: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
    },
    connectedAccount: {
      findMany: jest.fn(),
    },
    conversionJob: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    conversionItem: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  } as any;
  const jobsService = { enqueueConversion: jest.fn() } as any;
  const spotifyService = { createPlaylist: jest.fn(), addTracksToPlaylist: jest.fn() } as any;
  const youtubeService = { createPlaylist: jest.fn(), addVideoToPlaylist: jest.fn() } as any;
  const service = new ConversionsService(prisma, jobsService, spotifyService, youtubeService);

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.MOCK_EXTERNAL_APIS = 'true';
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
    prisma.conversionJob.create.mockResolvedValue({
      id: 'job-1',
      status: ConversionStatus.PENDING,
      sourcePlatform: Platform.SPOTIFY,
      targetPlatform: Platform.YOUTUBE,
    });
  });

  it('creates conversion job with pending status', async () => {
    const result = await service.create('user-1', {
      sourcePlatform: Platform.SPOTIFY,
      targetPlatform: Platform.YOUTUBE,
      sourcePlaylistId: 'playlist-1',
      targetPlaylistName: 'Final Harbor',
    });
    expect(result.status).toBe(ConversionStatus.PENDING);
    expect(jobsService.enqueueConversion).toHaveBeenCalledWith('job-1');
  });

  it('prevents conversion with equal source and target', async () => {
    await expect(
      service.create('user-1', {
        sourcePlatform: Platform.SPOTIFY,
        targetPlatform: Platform.SPOTIFY,
        sourcePlaylistId: 'playlist-1',
        targetPlaylistName: 'Final Harbor',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
