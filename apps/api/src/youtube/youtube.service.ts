import { Injectable } from '@nestjs/common';
import type { SourceMediaItem, TargetCandidate } from '../common/media.types';
import type { ExternalPlaylist } from '../spotify/spotify.types';
import { YoutubeApiClient } from './youtube-api.client';

@Injectable()
export class YoutubeService {
  constructor(private readonly client: YoutubeApiClient) {}

  private get mockEnabled() {
    return process.env.MOCK_EXTERNAL_APIS !== 'false';
  }

  async getUserPlaylists(userId: string): Promise<ExternalPlaylist[]> {
    if (this.mockEnabled) {
      return [
        {
          id: 'youtube-harbor-mix',
          name: 'Harbor Mix',
          description: 'Official audio and video demo playlist',
          tracksTotal: 5,
          platform: 'YOUTUBE',
        },
        {
          id: 'youtube-night-sail',
          name: 'Night Sail',
          description: 'A softer playlist for review flows',
          tracksTotal: 4,
          platform: 'YOUTUBE',
        },
      ];
    }
    const playlists = await this.paginateYoutube<{
      id: string;
      snippet?: { title?: string; description?: string };
      contentDetails?: { itemCount?: number };
    }>(userId, '/playlists?part=snippet,contentDetails&mine=true&maxResults=50');
    return playlists.map((playlist) => ({
      id: playlist.id,
      name: playlist.snippet?.title ?? playlist.id,
      description: playlist.snippet?.description,
      tracksTotal: playlist.contentDetails?.itemCount,
      platform: 'YOUTUBE',
    }));
  }

  async getPlaylistItems(userId: string, playlistId: string): Promise<SourceMediaItem[]> {
    if (this.mockEnabled) {
      const base = [
        {
          platform: 'YOUTUBE' as const,
          externalId: 'yt-1',
          title: 'Midnight Harbor official audio',
          artist: 'The Lunar Keys',
          durationMs: 212000,
        },
        {
          platform: 'YOUTUBE' as const,
          externalId: 'yt-2',
          title: 'Golden Compass',
          artist: 'Marina Vale',
          durationMs: 185000,
        },
        {
          platform: 'YOUTUBE' as const,
          externalId: 'yt-3',
          title: 'Soul Bridge lyrics',
          artist: 'Harbor Choir',
          durationMs: 241000,
        },
        {
          platform: 'YOUTUBE' as const,
          externalId: 'yt-4',
          title: 'Lost at Sea live session',
          artist: 'North Star Trio',
          durationMs: 248000,
        },
        {
          platform: 'YOUTUBE' as const,
          externalId: 'yt-5',
          title: 'Lantern Parade cover',
          artist: 'Mira Coast',
          durationMs: 223000,
        },
      ];
      return playlistId.includes('night') ? base.slice(0, 4) : base;
    }
    const items = await this.paginateYoutube<{
      snippet?: {
        title?: string;
        videoOwnerChannelTitle?: string;
        resourceId?: { videoId?: string };
      };
      contentDetails?: { videoId?: string };
    }>(userId, `/playlistItems?part=snippet,contentDetails&playlistId=${playlistId}&maxResults=50`);
    const videoIds = items
      .map((item) => item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId)
      .filter(Boolean) as string[];
    const durations = await this.getVideoDurations(userId, videoIds);
    return items
      .filter(
        (item) =>
          item.snippet?.title && (item.contentDetails?.videoId || item.snippet.resourceId?.videoId),
      )
      .map((item) => {
        const videoId = (item.contentDetails?.videoId ??
          item.snippet?.resourceId?.videoId) as string;
        return {
          platform: 'YOUTUBE',
          externalId: videoId,
          title: item.snippet?.title as string,
          artist: item.snippet?.videoOwnerChannelTitle,
          durationMs: durations.get(videoId),
        };
      });
  }

  async getPublicPlaylistItems(playlistId: string): Promise<SourceMediaItem[]> {
    if (this.mockEnabled) {
      return this.getPlaylistItems('mock-user', playlistId);
    }
    const items = await this.paginatePublicYoutube<{
      snippet?: {
        title?: string;
        videoOwnerChannelTitle?: string;
        resourceId?: { videoId?: string };
      };
      contentDetails?: { videoId?: string };
    }>(`/playlistItems?part=snippet,contentDetails&playlistId=${playlistId}&maxResults=50`);
    const videoIds = items
      .map((item) => item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId)
      .filter(Boolean) as string[];
    const durations = await this.getPublicVideoDurations(videoIds);
    return items
      .filter(
        (item) =>
          item.snippet?.title && (item.contentDetails?.videoId || item.snippet.resourceId?.videoId),
      )
      .map((item) => {
        const videoId = (item.contentDetails?.videoId ??
          item.snippet?.resourceId?.videoId) as string;
        return {
          platform: 'YOUTUBE',
          externalId: videoId,
          title: item.snippet?.title as string,
          artist: item.snippet?.videoOwnerChannelTitle,
          durationMs: durations.get(videoId),
        };
      });
  }

  async getPlaylistPreview(userId: string, playlistId: string) {
    if (this.mockEnabled) {
      const tracks = await this.getPlaylistItems(userId, playlistId);
      return {
        id: playlistId,
        name: playlistId.includes('night') ? 'Night Sail' : 'Harbor Mix',
        description: 'Mock YouTube playlist preview',
        owner: 'SoulBridge Demo',
        imageUrl: undefined,
        tracksTotal: tracks.length,
        url: `https://www.youtube.com/playlist?list=${playlistId}`,
        tracks,
      };
    }
    const playlist = await this.client.request<{
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          description?: string;
          channelTitle?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: { itemCount?: number };
      }>;
    }>(userId, `/playlists?part=snippet,contentDetails&id=${playlistId}&maxResults=1`);
    const item = playlist.items?.[0];
    if (!item) {
      throw new Error('YouTube playlist was not found or is not available for this account');
    }
    const tracks = await this.getPlaylistItems(userId, playlistId);
    const thumbnails = item.snippet?.thumbnails;
    return {
      id: item.id,
      name: item.snippet?.title ?? item.id,
      description: item.snippet?.description,
      owner: item.snippet?.channelTitle,
      imageUrl:
        thumbnails?.maxres?.url ??
        thumbnails?.standard?.url ??
        thumbnails?.high?.url ??
        thumbnails?.medium?.url ??
        thumbnails?.default?.url,
      tracksTotal: item.contentDetails?.itemCount ?? tracks.length,
      url: `https://www.youtube.com/playlist?list=${item.id}`,
      tracks,
    };
  }

  async getPublicPlaylistPreview(playlistId: string) {
    if (this.mockEnabled) {
      const tracks = await this.getPublicPlaylistItems(playlistId);
      return {
        id: playlistId,
        name: playlistId.includes('night') ? 'Night Sail' : 'Harbor Mix',
        description: 'Mock YouTube playlist preview',
        owner: 'SoulBridge Demo',
        imageUrl: undefined,
        tracksTotal: tracks.length,
        url: `https://www.youtube.com/playlist?list=${playlistId}`,
        tracks,
      };
    }
    const playlist = await this.client.publicRequest<{
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          description?: string;
          channelTitle?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: { itemCount?: number };
      }>;
    }>(`/playlists?part=snippet,contentDetails&id=${playlistId}&maxResults=1`);
    const item = playlist.items?.[0];
    if (!item) {
      throw new Error('YouTube playlist was not found or is not public');
    }
    const tracks = await this.getPublicPlaylistItems(playlistId);
    const thumbnails = item.snippet?.thumbnails;
    return {
      id: item.id,
      name: item.snippet?.title ?? item.id,
      description: item.snippet?.description,
      owner: item.snippet?.channelTitle,
      imageUrl:
        thumbnails?.maxres?.url ??
        thumbnails?.standard?.url ??
        thumbnails?.high?.url ??
        thumbnails?.medium?.url ??
        thumbnails?.default?.url,
      tracksTotal: item.contentDetails?.itemCount ?? tracks.length,
      url: `https://www.youtube.com/playlist?list=${item.id}`,
      tracks,
    };
  }

  async searchVideos(userId: string, query: string): Promise<TargetCandidate[]> {
    if (this.mockEnabled) {
      const clean = query.replace(/\s+/g, ' ').trim();
      return [
        {
          platform: 'YOUTUBE',
          externalId: `yt-candidate-${Buffer.from(clean).toString('base64url').slice(0, 10)}`,
          title: `${clean} official audio`,
          artist: clean.split(' ').slice(-2).join(' '),
          durationMs: 210000,
          url: `https://youtube.com/watch?v=${Buffer.from(clean).toString('base64url').slice(0, 11)}`,
        },
        {
          platform: 'YOUTUBE',
          externalId: `yt-cover-${Buffer.from(clean).toString('base64url').slice(0, 10)}`,
          title: `${clean} cover live`,
          artist: 'Harbor Sessions',
          durationMs: 252000,
          url: `https://youtube.com/watch?v=cover-${Buffer.from(clean).toString('base64url').slice(0, 6)}`,
        },
      ];
    }
    const result = await this.client.request<{
      items?: Array<{
        id?: { videoId?: string };
        snippet?: { title?: string; channelTitle?: string };
      }>;
    }>(
      userId,
      `/search?part=snippet&type=video&videoCategoryId=10&maxResults=10&q=${encodeURIComponent(query)}`,
    );
    const candidates =
      result.items?.filter((item) => item.id?.videoId && item.snippet?.title) ?? [];
    const durations = await this.getVideoDurations(
      userId,
      candidates.map((candidate) => candidate.id?.videoId as string),
    );
    return candidates.map((candidate) => {
      const videoId = candidate.id?.videoId as string;
      return {
        platform: 'YOUTUBE',
        externalId: videoId,
        title: candidate.snippet?.title as string,
        artist: candidate.snippet?.channelTitle,
        durationMs: durations.get(videoId),
        url: `https://www.youtube.com/watch?v=${videoId}`,
        rawPayload: candidate,
      };
    });
  }

  async createPlaylist(userId: string, title: string, description?: string) {
    if (this.mockEnabled) {
      return `mock-youtube-playlist-${title.toLowerCase().replace(/\W+/g, '-')}`;
    }
    const playlist = await this.client.request<{ id: string }>(
      userId,
      '/playlists?part=snippet,status',
      {
        method: 'POST',
        body: JSON.stringify({
          snippet: { title, description },
          status: { privacyStatus: 'private' },
        }),
      },
    );
    return playlist.id;
  }

  async addVideoToPlaylist(userId: string, playlistId: string, videoId: string) {
    if (this.mockEnabled) {
      return { added: videoId };
    }
    await this.client.request(userId, '/playlistItems?part=snippet', {
      method: 'POST',
      body: JSON.stringify({
        snippet: {
          playlistId,
          resourceId: {
            kind: 'youtube#video',
            videoId,
          },
        },
      }),
    });
    return { added: videoId };
  }

  private async paginateYoutube<T>(userId: string, path: string) {
    const items: T[] = [];
    let pageToken: string | undefined;
    do {
      const separator = path.includes('?') ? '&' : '?';
      const page = await this.client.request<{ items?: T[]; nextPageToken?: string }>(
        userId,
        pageToken ? `${path}${separator}pageToken=${pageToken}` : path,
      );
      items.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }

  private async paginatePublicYoutube<T>(path: string) {
    const items: T[] = [];
    let pageToken: string | undefined;
    do {
      const separator = path.includes('?') ? '&' : '?';
      const page = await this.client.publicRequest<{ items?: T[]; nextPageToken?: string }>(
        pageToken ? `${path}${separator}pageToken=${pageToken}` : path,
      );
      items.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }

  private async getVideoDurations(userId: string, videoIds: string[]) {
    const durations = new Map<string, number>();
    for (let index = 0; index < videoIds.length; index += 50) {
      const batch = videoIds.slice(index, index + 50);
      if (!batch.length) {
        continue;
      }
      const response = await this.client.request<{
        items?: Array<{ id: string; contentDetails?: { duration?: string } }>;
      }>(userId, `/videos?part=contentDetails&id=${batch.join(',')}`);
      for (const item of response.items ?? []) {
        const durationMs = this.parseIsoDurationMs(item.contentDetails?.duration);
        if (durationMs) {
          durations.set(item.id, durationMs);
        }
      }
    }
    return durations;
  }

  private async getPublicVideoDurations(videoIds: string[]) {
    const durations = new Map<string, number>();
    for (let index = 0; index < videoIds.length; index += 50) {
      const batch = videoIds.slice(index, index + 50);
      if (!batch.length) {
        continue;
      }
      const response = await this.client.publicRequest<{
        items?: Array<{ id: string; contentDetails?: { duration?: string } }>;
      }>(`/videos?part=contentDetails&id=${batch.join(',')}`);
      for (const item of response.items ?? []) {
        const durationMs = this.parseIsoDurationMs(item.contentDetails?.duration);
        if (durationMs) {
          durations.set(item.id, durationMs);
        }
      }
    }
    return durations;
  }

  private parseIsoDurationMs(duration?: string) {
    if (!duration) {
      return undefined;
    }
    const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration);
    if (!match) {
      return undefined;
    }
    const hours = Number(match[1] ?? 0);
    const minutes = Number(match[2] ?? 0);
    const seconds = Number(match[3] ?? 0);
    return (hours * 3600 + minutes * 60 + seconds) * 1000;
  }
}
