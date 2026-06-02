import { normalizeText, removeNoiseTerms } from './text-normalizer';

describe('TextNormalizer', () => {
  it('normalizes titles with accents', () => {
    expect(normalizeText('Coração do Mar')).toBe('coracao do mar');
  });

  it('removes noisy terms', () => {
    expect(removeNoiseTerms('Soul Bridge (Official Video) Lyrics HD')).toBe('soul bridge');
  });
});
