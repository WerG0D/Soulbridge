import { MatchingService } from './matching.service';

describe('MatchingService', () => {
  const service = new MatchingService();
  const source = {
    platform: 'SPOTIFY' as const,
    externalId: 'sp-1',
    title: 'Midnight Harbor',
    artist: 'The Lunar Keys',
    durationMs: 212000,
  };

  it('compares similar strings', () => {
    const result = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-1',
      title: 'Midnight Harbor official audio',
      artist: 'The Lunar Keys',
      durationMs: 213000,
    });
    expect(result.score).toBeGreaterThan(0.82);
  });

  it('penalizes cover remix and live terms', () => {
    const clean = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-clean',
      title: 'Midnight Harbor',
      artist: 'The Lunar Keys',
      durationMs: 212000,
    });
    const noisy = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-noisy',
      title: 'Midnight Harbor cover remix live',
      artist: 'The Lunar Keys',
      durationMs: 212000,
    });
    expect(noisy.score).toBeLessThan(clean.score);
  });

  it('adds useful YouTube official audio and topic signal', () => {
    const result = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-topic',
      title: 'Midnight Harbor official audio topic',
      artist: 'The Lunar Keys',
      durationMs: 212000,
    });
    expect(result.reasons.join(' ')).toContain('helpful terms');
  });

  it('classifies high confidence', () => {
    const result = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-high',
      title: 'Midnight Harbor official audio',
      artist: 'The Lunar Keys',
      durationMs: 212000,
    });
    expect(result.confidence).toBe('HIGH');
  });

  it('classifies medium confidence', () => {
    const result = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-medium',
      title: 'Midnight Harbour',
      artist: 'Lunar Keys',
      durationMs: 238000,
    });
    expect(result.confidence).toBe('MEDIUM');
  });

  it('rejects noisy live cover remix candidates as none', () => {
    const result = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-low',
      title: 'Midnight Harbor live cover remix',
      artist: 'The Lunar Keys',
      durationMs: 260000,
    });
    expect(result.confidence).toBe('NONE');
    expect(service.needsReview(result.confidence)).toBe(true);
  });

  it('classifies none confidence and needs review', () => {
    const result = service.calculateMatchScore(source, {
      platform: 'YOUTUBE',
      externalId: 'yt-none',
      title: 'Totally Different Song',
      artist: 'Another Artist',
      durationMs: 340000,
    });
    expect(result.confidence).toBe('NONE');
    expect(service.needsReview(result.confidence)).toBe(true);
  });
});
