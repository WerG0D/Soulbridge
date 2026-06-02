import { Injectable } from '@nestjs/common';
import type { SourceMediaItem, TargetCandidate } from '../common/media.types';
import { SpotifyApiClient } from './spotify-api.client';
import type { ExternalPlaylist } from './spotify.types';

@Injectable()
export class SpotifyService {
  constructor(private readonly client: SpotifyApiClient) {}

  private get mockEnabled() {
    return process.env.MOCK_EXTERNAL_APIS !== 'false';
  }

  async getUserPlaylists(userId: string): Promise<ExternalPlaylist[]> {
    if (this.mockEnabled) {
      return [
        {
          id: 'spotify-voyage-classics',
          name: 'Voyage Classics',
          description: 'A reliable demo source harbor',
          tracksTotal: 5,
          platform: 'SPOTIFY',
        },
        {
          id: 'spotify-soul-sync',
          name: 'Soul Sync',
          description: 'Warm tracks for conversion demos',
          tracksTotal: 4,
          platform: 'SPOTIFY',
        },
      ];
    }
    const playlists = await this.paginateSpotify<{
      id: string;
      name: string;
      description?: string;
      tracks?: { total?: number };
    }>(userId, '/me/playlists?limit=50');
    return playlists.map((playlist) => ({
      id: playlist.id,
      name: playlist.name,
      description: playlist.description,
      tracksTotal: playlist.tracks?.total,
      platform: 'SPOTIFY',
    }));
  }

  async getPlaylistTracks(userId: string, playlistId: string): Promise<SourceMediaItem[]> {
    if (this.mockEnabled) {
      const base = [
        {
          platform: 'SPOTIFY' as const,
          externalId: 'sp-1',
          title: 'Midnight Harbor',
          artist: 'The Lunar Keys',
          album: 'Tide Notes',
          durationMs: 212000,
        },
        {
          platform: 'SPOTIFY' as const,
          externalId: 'sp-2',
          title: 'Golden Compass',
          artist: 'Marina Vale',
          album: 'Sea Glass',
          durationMs: 185000,
        },
        {
          platform: 'SPOTIFY' as const,
          externalId: 'sp-3',
          title: 'Soul Bridge',
          artist: 'Harbor Choir',
          album: 'Crossings',
          durationMs: 241000,
        },
        {
          platform: 'SPOTIFY' as const,
          externalId: 'sp-4',
          title: 'Lost at Sea',
          artist: 'North Star Trio',
          album: 'Signal Fires',
          durationMs: 198000,
        },
        {
          platform: 'SPOTIFY' as const,
          externalId: 'sp-5',
          title: 'Lantern Parade',
          artist: 'Mira Coast',
          album: 'Afterglow',
          durationMs: 223000,
        },
      ];
      return playlistId.includes('soul') ? base.slice(0, 4) : base;
    }
    const items = await this.paginateSpotify<{
      track?: {
        id?: string;
        name?: string;
        uri?: string;
        duration_ms?: number;
        album?: { name?: string };
        artists?: Array<{ name: string }>;
      };
    }>(userId, `/playlists/${playlistId}/tracks?limit=100`);
    return items
      .filter((item) => item.track?.id && item.track.name)
      .map((item) => ({
        platform: 'SPOTIFY',
        externalId: item.track?.id as string,
        title: item.track?.name as string,
        artist: item.track?.artists?.map((artist) => artist.name).join(', '),
        album: item.track?.album?.name,
        durationMs: item.track?.duration_ms,
      }));
  }

  async getPublicPlaylistTracks(playlistId: string): Promise<SourceMediaItem[]> {
    const items = await this.paginatePublicSpotify<{
      track?: {
        id?: string;
        name?: string;
        duration_ms?: number;
        album?: { name?: string };
        artists?: Array<{ name: string }>;
      };
    }>(`/playlists/${playlistId}/tracks?limit=100&fields=items(track(id,name,duration_ms,album(name),artists(name))),next`);
    return items
      .filter((item) => item.track?.id && item.track.name)
      .map((item) => ({
        platform: 'SPOTIFY',
        externalId: item.track?.id as string,
        title: item.track?.name as string,
        artist: item.track?.artists?.map((artist) => artist.name).join(', '),
        album: item.track?.album?.name,
        durationMs: item.track?.duration_ms,
      }));
  }

  async getPublicPlaylistPreview(playlistId: string) {
    const playlist = await this.client.publicRequest<{
      id: string;
      name: string;
      description?: string;
      owner?: { display_name?: string };
      images?: Array<{ url: string }>;
      tracks?: { total?: number };
      external_urls?: { spotify?: string };
    }>(
      `/playlists/${playlistId}?fields=id,name,description,owner(display_name),images(url),tracks(total),external_urls(spotify)`,
    );
    const tracks = await this.getPublicPlaylistTracks(playlistId);
    return {
      id: playlist.id,
      name: playlist.name,
      description: playlist.description,
      owner: playlist.owner?.display_name,
      imageUrl: playlist.images?.[0]?.url,
      tracksTotal: playlist.tracks?.total ?? tracks.length,
      url: playlist.external_urls?.spotify,
      tracks,
    };
  }

  async searchTracks(userId: string, query: string): Promise<TargetCandidate[]> {
    if (this.mockEnabled) {
      const clean = query.replace(/\s+/g, ' ').trim();
      return [
        {
          platform: 'SPOTIFY',
          externalId: `sp-candidate-${Buffer.from(clean).toString('base64url').slice(0, 10)}`,
          title: clean,
          artist: clean.split(' ').slice(-2).join(' '),
          durationMs: 210000,
          url: `https://open.spotify.com/track/mock-${encodeURIComponent(clean)}`,
        },
        {
          platform: 'SPOTIFY',
          externalId: `sp-remix-${Buffer.from(clean).toString('base64url').slice(0, 10)}`,
          title: `${clean} remix live`,
          artist: 'Unknown Crew',
          durationMs: 260000,
          url: `https://open.spotify.com/track/remix-${encodeURIComponent(clean)}`,
        },
      ];
    }
    const result = await this.client.request<{
      tracks?: {
        items?: Array<{
          id: string;
          name: string;
          uri: string;
          duration_ms?: number;
          external_urls?: { spotify?: string };
          artists?: Array<{ name: string }>;
        }>;
      };
    }>(userId, `/search?type=track&limit=5&q=${encodeURIComponent(query)}`);
    return (
      result.tracks?.items?.map((track) => ({
        platform: 'SPOTIFY',
        externalId: track.uri,
        title: track.name,
        artist: track.artists?.map((artist) => artist.name).join(', '),
        durationMs: track.duration_ms,
        url: track.external_urls?.spotify,
        rawPayload: track,
      })) ?? []
    );
  }

  async createPlaylist(userId: string, name: string, description?: string) {
    if (this.mockEnabled) {
      return `mock-spotify-playlist-${name.toLowerCase().replace(/\W+/g, '-')}`;
    }
    const playlist = await this.client.request<{ id: string }>(userId, '/me/playlists', {
      method: 'POST',
      body: JSON.stringify({ name, description, public: false }),
    });
    return playlist.id;
  }

  async addTracksToPlaylist(userId: string, playlistId: string, trackUris: string[]) {
    if (this.mockEnabled) {
      return { added: trackUris.length };
    }
    for (let index = 0; index < trackUris.length; index += 100) {
      await this.client.request(userId, `/playlists/${playlistId}/tracks`, {
        method: 'POST',
        body: JSON.stringify({ uris: trackUris.slice(index, index + 100) }),
      });
    }
    return { added: trackUris.length };
  }

  private async paginateSpotify<T>(userId: string, path: string) {
    const items: T[] = [];
    let nextPath: string | null = path;
    while (nextPath) {
      const requestPath = nextPath;
      const page: { items: T[]; next?: string | null } = await this.client.request(
        userId,
        requestPath,
      );
      if (!Array.isArray(page.items)) {
        throw new Error(`Spotify response did not include an items array for ${requestPath}`);
      }
      items.push(...page.items);
      nextPath = page.next ? page.next.replace('https://api.spotify.com/v1', '') : null;
    }
    return items;
  }

  private async paginatePublicSpotify<T>(path: string) {
    const items: T[] = [];
    let nextPath: string | null = path;
    while (nextPath) {
      const requestPath = nextPath;
      const page: { items: T[]; next?: string | null } = await this.client.publicRequest(
        requestPath,
      );
      if (!Array.isArray(page.items)) {
        throw new Error(`Spotify response did not include an items array for ${requestPath}`);
      }
      items.push(...page.items);
      nextPath = page.next ? page.next.replace('https://api.spotify.com/v1', '') : null;
    }
    return items;
  }
}
