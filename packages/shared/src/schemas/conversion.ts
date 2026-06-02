import { PLATFORMS } from '../constants/status';
import type { Platform } from '../types/platform';

export interface CreateConversionInput {
  sourcePlatform: Platform;
  targetPlatform: Platform;
  sourcePlaylistId: string;
  targetPlaylistName: string;
}

export function isPlatform(value: string): value is Platform {
  return (PLATFORMS as readonly string[]).includes(value);
}
