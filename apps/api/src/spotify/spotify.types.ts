import type { SourceMediaItem, TargetCandidate } from '../common/media.types';

export interface ExternalPlaylist {
  id: string;
  name: string;
  description?: string;
  tracksTotal?: number;
  platform: 'SPOTIFY' | 'YOUTUBE';
}

export type SpotifyTrack = SourceMediaItem;

export type SpotifyCandidate = TargetCandidate;
