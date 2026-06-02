const BAD_TERMS = [
  'lyric video',
  'official lyrics',
  'lyrics',
  'ao vivo',
  'live',
  'cover',
  'remix',
  'slowed',
  'nightcore',
  'instrumental',
  'karaoke',
  'sped up',
  'edit',
  'fanmade',
  'reaction',
  'visualizer',
  'tradução',
  'traducao',
  'legendado',
  'sub español',
  'sub espanol',
  'hd',
];

const SOFT_TERMS = [
  'official video',
  'official music video',
  'music video',
  'official audio',
  'topic',
  'provided to youtube by',
  'auto-generated',
];

export function stripAccents(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeText(value?: string) {
  if (!value) {
    return '';
  }
  return stripAccents(value)
    .toLowerCase()
    .replace(/[()[\]{}]/g, ' ')
    .replace(/[^\w\s&'-]/g, ' ')
    .replace(/\bthe\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function removeNoiseTerms(value?: string) {
  let normalized = normalizeText(value);
  for (const term of [...BAD_TERMS, ...SOFT_TERMS]) {
    normalized = normalized.replace(new RegExp(`\\b${term.replace(/\s+/g, '\\s+')}\\b`, 'g'), ' ');
  }
  return normalized.replace(/\s+/g, ' ').trim();
}

export function tokenize(value?: string) {
  return removeNoiseTerms(value)
    .split(' ')
    .map((token) => token.trim())
    .filter((token) => token.length > 1);
}

export function termPresence(value: string, terms: string[]) {
  const normalized = normalizeText(value);
  return terms.filter((term) =>
    new RegExp(`\\b${term.replace(/\s+/g, '\\s+')}\\b`).test(normalized),
  );
}

export const badTerms = BAD_TERMS;
export const youtubeHelpfulTerms = [
  'official audio',
  'topic',
  'provided to youtube by',
  'auto-generated',
];

export function primaryArtist(value?: string) {
  return (
    normalizeText(value)
      .split(/\s*(?:,|&|feat\.?|ft\.?|featuring| x | with )\s*/)
      .map((artist) => artist.trim())
      .filter(Boolean)[0] ?? ''
  );
}

export function stripArtistFromTitle(title: string, artist?: string) {
  let normalized = removeNoiseTerms(title);
  for (const token of tokenize(artist)) {
    normalized = normalized.replace(new RegExp(`\\b${token}\\b`, 'g'), ' ');
  }
  return normalized.replace(/\s+/g, ' ').trim();
}
