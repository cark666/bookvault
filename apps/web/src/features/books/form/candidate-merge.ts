import type { IsbnCandidate } from '@bookvault/shared';

import { isBlank, trimAuthors, yearValue } from './form-values';
import type { BookFormValues } from './form-values';

/**
 * Completa desde un candidato solo los campos vacíos. Nunca cambia el ISBN
 * escrito ni sobrescribe lo que el usuario ya introdujo.
 */
export function applyCandidate(values: BookFormValues, candidate: IsbnCandidate): BookFormValues {
  return {
    ...values,
    ...(isBlank(values.title) ? { title: candidate.title } : {}),
    ...(trimAuthors(values.authors).length === 0 ? { authors: [...candidate.authors] } : {}),
    ...(yearValue(values.publishedYear) === undefined && candidate.publishedYear !== undefined
      ? { publishedYear: candidate.publishedYear }
      : {}),
    ...(isBlank(values.publisher) && candidate.publisher !== undefined
      ? { publisher: candidate.publisher }
      : {}),
    ...(isBlank(values.coverUrl) && candidate.coverUrl !== undefined
      ? { coverUrl: candidate.coverUrl }
      : {}),
  };
}
