import { Injectable } from '@nestjs/common';
import type {
  MatchConfidenceValue,
  MatchResult,
  SourceMediaItem,
  TargetCandidate,
} from '../common/media.types';
import {
  badTerms,
  normalizeText,
  primaryArtist,
  removeNoiseTerms,
  stripArtistFromTitle,
  termPresence,
  tokenize,
  youtubeHelpfulTerms,
} from './text-normalizer';

@Injectable()
export class MatchingService {
  calculateMatchScore(source: SourceMediaItem, candidate: TargetCandidate): MatchResult {
    const cleanSourceTitle = removeNoiseTerms(source.title);
    const cleanCandidateTitle = stripArtistFromTitle(candidate.title, source.artist);
    const titleScore = this.titleSimilarity(cleanSourceTitle, cleanCandidateTitle, candidate.title);
    const artistScore = this.artistSimilarity(source.artist, candidate.artist, candidate.title);
    const durationScore = this.durationSimilarity(source.durationMs, candidate.durationMs);
    const keywordScore = this.keywordAdjustment(source, candidate);
    const directPenalty = this.mismatchedTerms(source, candidate).reduce(
      (sum, term) =>
        sum +
        (term === 'live' || term === 'ao vivo' || term === 'cover' || term === 'remix'
          ? 0.16
          : 0.07),
      0,
    );
    const hardMismatchPenalty = titleScore < 0.38 && durationScore < 0.55 ? 0.18 : 0;
    let score = this.clamp(
      titleScore * 0.5 +
        artistScore * 0.25 +
        durationScore * 0.18 +
        keywordScore * 0.07 -
        directPenalty -
        hardMismatchPenalty,
    );
    if (artistScore < 0.22 && titleScore < 0.72) {
      score = Math.min(score, 0.44);
    }
    if (artistScore < 0.12 && source.title.split(/\s+/).length <= 3) {
      score = Math.min(score, 0.39);
    }
    const rounded = Number(score.toFixed(3));
    return {
      score: rounded,
      confidence: this.confidenceFor(rounded),
      reasons: this.reasons(
        titleScore,
        artistScore,
        durationScore,
        keywordScore,
        source,
        candidate,
      ),
    };
  }

  needsReview(confidence: MatchConfidenceValue) {
    return confidence === 'LOW' || confidence === 'NONE';
  }

  private artistSimilarity(
    sourceArtist?: string,
    candidateArtist?: string,
    candidateTitle?: string,
  ) {
    if (!sourceArtist) {
      return 0.55;
    }
    const sourcePrimary = primaryArtist(sourceArtist);
    const explicitArtist = Math.max(
      this.stringSimilarity(removeNoiseTerms(sourceArtist), removeNoiseTerms(candidateArtist)),
      this.stringSimilarity(sourcePrimary, removeNoiseTerms(candidateArtist)),
    );
    const titleArtist = this.stringSimilarity(
      removeNoiseTerms(sourceArtist),
      removeNoiseTerms(candidateTitle),
    );
    const primaryInTitle = this.stringSimilarity(sourcePrimary, removeNoiseTerms(candidateTitle));
    return Math.max(explicitArtist, titleArtist * 0.7, primaryInTitle * 0.85);
  }

  private titleSimilarity(sourceTitle: string, candidateTitle: string, rawCandidateTitle?: string) {
    const base = this.stringSimilarity(sourceTitle, candidateTitle);
    const candidateRaw = removeNoiseTerms(rawCandidateTitle);
    const sourceTokens = tokenize(sourceTitle);
    const candidateTokens = new Set(tokenize(candidateRaw));
    const coverage =
      sourceTokens.length === 0
        ? 0
        : sourceTokens.filter((token) => candidateTokens.has(token)).length / sourceTokens.length;
    const phraseBonus =
      candidateRaw.includes(sourceTitle) || candidateTitle.includes(sourceTitle) ? 0.18 : 0;
    return this.clamp(Math.max(base, coverage * 0.88) + phraseBonus);
  }

  private stringSimilarity(a: string, b: string) {
    if (!a && !b) {
      return 1;
    }
    if (!a || !b) {
      return 0;
    }
    const aTokens = new Set(tokenize(a));
    const bTokens = new Set(tokenize(b));
    const intersection = [...aTokens].filter((token) => bTokens.has(token)).length;
    const union = new Set([...aTokens, ...bTokens]).size;
    const jaccard = union === 0 ? 0 : intersection / union;
    const distanceScore = 1 - this.levenshtein(a, b) / Math.max(a.length, b.length, 1);
    return this.clamp(jaccard * 0.55 + distanceScore * 0.45);
  }

  private durationSimilarity(sourceMs?: number, candidateMs?: number) {
    if (!sourceMs || !candidateMs) {
      return 0.55;
    }
    const diff = Math.abs(sourceMs - candidateMs);
    if (diff <= 3000) {
      return 1;
    }
    if (diff <= 10000) {
      return 0.88;
    }
    if (diff <= 30000) {
      return 0.66;
    }
    if (diff <= 60000) {
      return 0.35;
    }
    return 0.1;
  }

  private keywordAdjustment(source: SourceMediaItem, candidate: TargetCandidate) {
    const bad = this.mismatchedTerms(source, candidate);
    const helpful =
      candidate.platform === 'YOUTUBE'
        ? termPresence(candidate.title ?? '', youtubeHelpfulTerms)
        : [];
    const sourceTerms = termPresence(source.title ?? '', badTerms);
    const alignedLiveBonus =
      (sourceTerms.includes('live') || sourceTerms.includes('ao vivo')) &&
      (termPresence(candidate.title ?? '', badTerms).includes('live') ||
        termPresence(candidate.title ?? '', badTerms).includes('ao vivo'))
        ? 0.16
        : 0;
    const artistChannelBonus = this.artistChannelBonus(source.artist, candidate.artist);
    const penalty = bad.reduce(
      (sum, term) => sum + (term === 'live' || term === 'cover' || term === 'remix' ? 0.28 : 0.14),
      0,
    );
    const bonus = helpful.length * 0.18;
    return this.clamp(0.62 + bonus + alignedLiveBonus + artistChannelBonus - penalty);
  }

  private mismatchedTerms(source: SourceMediaItem, candidate: TargetCandidate) {
    const sourceTerms = new Set(termPresence(source.title ?? '', badTerms));
    return termPresence(candidate.title ?? '', badTerms).filter((term) => !sourceTerms.has(term));
  }

  private artistChannelBonus(sourceArtist?: string, candidateArtist?: string) {
    const sourcePrimary = primaryArtist(sourceArtist);
    const candidate = normalizeText(candidateArtist).replace(/\s+-\s+topic$/, '');
    if (!sourcePrimary || !candidate) {
      return 0;
    }
    return candidate.includes(sourcePrimary) || sourcePrimary.includes(candidate) ? 0.14 : 0;
  }

  private confidenceFor(score: number): MatchConfidenceValue {
    if (score >= 0.82) {
      return 'HIGH';
    }
    if (score >= 0.65) {
      return 'MEDIUM';
    }
    if (score >= 0.45) {
      return 'LOW';
    }
    return 'NONE';
  }

  private reasons(
    titleScore: number,
    artistScore: number,
    durationScore: number,
    keywordScore: number,
    source: SourceMediaItem,
    candidate: TargetCandidate,
  ) {
    const reasons = [
      `title similarity ${(titleScore * 100).toFixed(0)}%`,
      `artist similarity ${(artistScore * 100).toFixed(0)}%`,
      `duration similarity ${(durationScore * 100).toFixed(0)}%`,
    ];
    const bad = this.mismatchedTerms(source, candidate);
    const helpful = termPresence(candidate.title ?? '', youtubeHelpfulTerms);
    if (bad.length) {
      reasons.push(`penalized terms: ${bad.join(', ')}`);
    }
    if (helpful.length) {
      reasons.push(`helpful terms: ${helpful.join(', ')}`);
    }
    reasons.push(`keyword adjustment ${(keywordScore * 100).toFixed(0)}%`);
    return reasons;
  }

  private levenshtein(a: string, b: string) {
    const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j += 1) {
      matrix[0][j] = j;
    }
    for (let i = 1; i <= a.length; i += 1) {
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost,
        );
      }
    }
    return matrix[a.length][b.length];
  }

  private clamp(value: number) {
    return Math.max(0, Math.min(1, value));
  }
}
