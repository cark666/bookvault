import type { IsbnDifference, IsbnValidateResponse } from '@bookvault/shared';

import { isBlank, trimAuthors, yearValue } from './form-values';
import type { BookFormValues } from './form-values';

export type MatchResponse = Extract<IsbnValidateResponse, { status: 'verified' | 'mismatch' }>;

function differenceValue(
  differences: IsbnDifference[],
  field: IsbnDifference['field'],
): string | undefined {
  return differences.find((difference) => difference.field === field)?.registry;
}

function differenceYear(differences: IsbnDifference[]): number | undefined {
  const raw = differenceValue(differences, 'year');

  if (raw === undefined) {
    return undefined;
  }

  const parsed = Number(raw);

  return Number.isInteger(parsed) ? parsed : undefined;
}

/**
 * Aplica el registro de la comprobación.
 * - `mismatch`: el usuario confirma y se sustituyen título, autoría y sinopsis;
 *   año y editorial salen de las diferencias. La portada no viaja en la respuesta.
 * - `verified`: solo se completan los campos vacíos.
 */
export function applyRegistryDifferences(
  values: BookFormValues,
  response: MatchResponse,
): BookFormValues {
  const year = differenceYear(response.differences);
  const publisher = differenceValue(response.differences, 'publisher');

  if (response.status === 'mismatch') {
    return {
      ...values,
      title: response.registryTitle,
      authors: [...response.registryAuthors],
      ...(response.registrySynopsis ? { synopsis: response.registrySynopsis } : {}),
      ...(year !== undefined ? { publishedYear: year } : {}),
      ...(publisher !== undefined ? { publisher } : {}),
    };
  }

  return {
    ...values,
    title: isBlank(values.title) ? response.registryTitle : values.title,
    authors:
      trimAuthors(values.authors).length > 0 ? values.authors : [...response.registryAuthors],
    ...(isBlank(values.synopsis) && response.registrySynopsis
      ? { synopsis: response.registrySynopsis }
      : {}),
    ...(yearValue(values.publishedYear) === undefined && year !== undefined
      ? { publishedYear: year }
      : {}),
    ...(isBlank(values.publisher) && publisher !== undefined ? { publisher } : {}),
  };
}
