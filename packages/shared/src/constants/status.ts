export const CONVERSION_STATUSES = [
  'PENDING',
  'PROCESSING',
  'NEEDS_REVIEW',
  'READY_TO_CONFIRM',
  'CREATING_PLAYLIST',
  'COMPLETED',
  'FAILED',
] as const;

export const MATCH_CONFIDENCES = ['HIGH', 'MEDIUM', 'LOW', 'NONE'] as const;

export const PLATFORMS = ['SPOTIFY', 'YOUTUBE'] as const;
