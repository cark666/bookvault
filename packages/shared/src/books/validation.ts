import { classifyRecord } from '../isbn/compare.js';
import type { IsbnDifference } from '../schemas/isbn.js';

export interface RegistryValidationLike<TDate> {
  status: 'verified' | 'mismatch';
  checkedAt: TDate;
  registryTitle: string;
  registryAuthors: string[];
  registrySynopsis?: string;
  differences: IsbnDifference[];
}

export interface LookupValidationLike<TDate> {
  status: 'not_found' | 'no_isbn';
  checkedAt: TDate;
}

export type ValidationLike<TDate> =
  | RegistryValidationLike<TDate>
  | LookupValidationLike<TDate>;

/**
 * Recalcula el estado con el registro ya almacenado, sin red. Solo aplica a
 * `verified` y `mismatch`; conserva `checkedAt`, la sinopsis del registro y las
 * diferencias informativas de año y editorial. Es genérica en el tipo de fecha
 * para servir tanto a la API (Date) como a la UI (ISO 8601).
 */
export function recalculateValidation<TDate>(
  validation: ValidationLike<TDate>,
  title: string,
  authors: string[],
): ValidationLike<TDate> {
  if (validation.status !== 'verified' && validation.status !== 'mismatch') {
    return validation;
  }

  const classification = classifyRecord(
    { title, authors },
    {
      title: validation.registryTitle,
      authors: validation.registryAuthors,
    },
  );
  const informative = validation.differences.filter(
    (difference) => difference.field === 'year' || difference.field === 'publisher',
  );

  return {
    status: classification.status,
    checkedAt: validation.checkedAt,
    registryTitle: validation.registryTitle,
    registryAuthors: [...validation.registryAuthors],
    ...(validation.registrySynopsis
      ? { registrySynopsis: validation.registrySynopsis }
      : {}),
    differences: [...classification.differences, ...informative],
  };
}
