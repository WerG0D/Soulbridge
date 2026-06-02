export type MediaPlatform = 'SPOTIFY' | 'YOUTUBE';

export type MatchConfidenceValue = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export interface SourceMediaItem {
  platform: MediaPlatform;
  externalId: string;
  title: string;
  artist?: string;
  album?: string;
  durationMs?: number;
}

export interface TargetCandidate {
  platform: MediaPlatform;
  externalId: string;
  title: string;
  artist?: string;
  durationMs?: number;
  url?: string;
  rawPayload?: unknown;
}

export interface MatchResult {
  score: number;
  confidence: MatchConfidenceValue;
  reasons: string[];
}
