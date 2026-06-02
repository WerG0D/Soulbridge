export type Platform = 'SPOTIFY' | 'YOUTUBE';

export type ConversionStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'NEEDS_REVIEW'
  | 'READY_TO_CONFIRM'
  | 'CREATING_PLAYLIST'
  | 'COMPLETED'
  | 'FAILED';

export type MatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export interface SourceMediaItem {
  platform: Platform;
  externalId: string;
  title: string;
  artist?: string;
  album?: string;
  durationMs?: number;
}

export interface TargetCandidate {
  platform: Platform;
  externalId: string;
  title: string;
  artist?: string;
  durationMs?: number;
  url?: string;
  rawPayload?: unknown;
}

export interface MatchResult {
  score: number;
  confidence: MatchConfidence;
  reasons: string[];
}
