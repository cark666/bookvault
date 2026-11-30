import { ISBN_CANDIDATE_WEIGHTS, ISBN_MAX_CANDIDATES } from '../constants/isbn.js';
import type { IsbnCandidate } from '../schemas/isbn.js';
import { authorsMatch, normalizeText, titleSimilarity } from './compare.js';

export interface CandidateSubject {
  isbn13: string;
  title: string;
  authors: string[];
  publishedYear?: number;
  publisher?: string;
}

export type CandidateInput = Omit<IsbnCandidate, 'score'>;

/**
 * Puntúa un candidato entre 0 y 1 con ISBN exacto, título, autoría y año.
 * La editorial no puntúa; solo se muestra como diferencia informativa.
 */
export function scoreCandidate(subject: CandidateSubject, candidate: CandidateInput): number {
  const isbnExact = candidate.isbn13 === subject.isbn13 ? 1 : 0;
  const title = titleSimilarity(subject.title, candidate.title);
  const authors = authorsMatch(subject.authors, candidate.authors) ? 1 : 0;
  const year =
    subject.publishedYear !== undefined && candidate.publishedYear !== undefined
      ? Math.max(0, 1 - Math.abs(subject.publishedYear - candidate.publishedYear) / 10)
      : 0;

  return (
    ISBN_CANDIDATE_WEIGHTS.isbnExact * isbnExact +
    ISBN_CANDIDATE_WEIGHTS.title * title +
    ISBN_CANDIDATE_WEIGHTS.authors * authors +
    ISBN_CANDIDATE_WEIGHTS.year * year
  );
}

function candidateKey(candidate: CandidateInput): string {
  if (candidate.isbn13) {
    return candidate.isbn13;
  }

  const authors = candidate.authors.map((author) => normalizeText(author)).sort().join('|');

  return `${normalizeText(candidate.title)}|${authors}`;
}

/**
 * Puntúa, deduplica, ordena y recorta los candidatos a cinco.
 */
export function rankCandidates(
  subject: CandidateSubject,
  candidates: CandidateInput[],
): IsbnCandidate[] {
  const bestByKey = new Map<string, IsbnCandidate>();

  for (const candidate of candidates) {
    const scored: IsbnCandidate = {
      ...candidate,
      score: scoreCandidate(subject, candidate),
    };
    const key = candidateKey(candidate);
    const existing = bestByKey.get(key);

    if (!existing || scored.score > existing.score) {
      bestByKey.set(key, scored);
    }
  }

  return [...bestByKey.values()]
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      const left = normalizeText(a.title);
      const right = normalizeText(b.title);

      if (left === right) {
        return 0;
      }

      return left < right ? -1 : 1;
    })
    .slice(0, ISBN_MAX_CANDIDATES);
}
