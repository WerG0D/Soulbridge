import type { CreateConversionInput } from '@soulbridge/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...init?.headers,
    },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  tracksTotal?: number;
  platform: 'SPOTIFY' | 'YOUTUBE';
}

export interface Conversion {
  id: string;
  sourcePlatform: 'SPOTIFY' | 'YOUTUBE';
  targetPlatform: 'SPOTIFY' | 'YOUTUBE';
  sourcePlaylistId: string;
  sourcePlaylistName?: string;
  targetPlaylistName: string;
  targetPlaylistId?: string;
  status: string;
  totalItems: number;
  processedItems: number;
  highConfidence: number;
  mediumConfidence: number;
  lowConfidence: number;
  noMatch: number;
  createdAt: string;
}

export interface ConversionItem {
  id: string;
  sourceTitle: string;
  sourceArtist?: string;
  sourceDurationMs?: number;
  selectedTargetId?: string;
  selectedTargetTitle?: string;
  selectedTargetUrl?: string;
  matchScore?: number;
  confidence: string;
  needsReview: boolean;
  ignored: boolean;
  candidates: Array<{
    id: string;
    targetExternalId: string;
    targetTitle: string;
    targetArtist?: string;
    targetDurationMs?: number;
    targetUrl?: string;
    score: number;
    reasons?: string[];
  }>;
}

const fallbackConversions: Conversion[] = [
  {
    id: 'demo-conversion',
    sourcePlatform: 'SPOTIFY',
    targetPlatform: 'YOUTUBE',
    sourcePlaylistId: 'spotify-voyage-classics',
    targetPlaylistName: 'Voyage Classics on YouTube',
    status: 'NEEDS_REVIEW',
    totalItems: 5,
    processedItems: 5,
    highConfidence: 3,
    mediumConfidence: 1,
    lowConfidence: 1,
    noMatch: 0,
    createdAt: new Date().toISOString(),
  },
];

export async function safe<T>(callback: () => Promise<T>, fallback: T) {
  try {
    return await callback();
  } catch {
    return fallback;
  }
}

export const api = {
  getCurrentUser: () => request('/auth/me'),
  getConnectedAccounts: () => request('/auth/accounts'),
  getSpotifyPlaylists: () => request<Playlist[]>('/spotify/playlists'),
  getYoutubePlaylists: () => request<Playlist[]>('/youtube/playlists'),
  getPlaylists: () => request<Playlist[]>('/playlists'),
  createConversion: (input: CreateConversionInput) =>
    request<Conversion>('/conversions', { method: 'POST', body: JSON.stringify(input) }),
  getConversions: () => request<Conversion[]>('/conversions'),
  getConversionById: (id: string) => request<Conversion>(`/conversions/${id}`),
  getConversionItems: (id: string) => request<ConversionItem[]>(`/conversions/${id}/items`),
  updateConversionItem: (id: string, itemId: string, input: Partial<ConversionItem>) =>
    request<ConversionItem>(`/conversions/${id}/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  confirmConversion: (id: string) =>
    request<Conversion>(`/conversions/${id}/confirm`, { method: 'POST' }),
  fallbackConversions,
};
