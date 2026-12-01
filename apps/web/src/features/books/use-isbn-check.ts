import type { IsbnValidateRequest, IsbnValidateResponse } from '@bookvault/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { validateIsbn } from './books.api';
import { isBlank, trimAuthors, yearValue } from './form/form-values';
import type { BookFormValues } from './form/form-values';

/** Forma canónica de comparar el ISBN escrito: sin guiones, espacios ni minúsculas. */
export function isbnSignature(value: string | undefined): string {
  return (value ?? '').replace(/[-\s]/g, '').toUpperCase();
}

/**
 * Cuerpo de la comprobación a partir del formulario. Exige título e ISBN porque
 * el contrato los necesita para comparar; nunca se consulta por pulsación.
 */
export function isbnCheckPayload(values: BookFormValues): IsbnValidateRequest | null {
  const isbn = (values.isbn ?? '').trim();
  const title = (values.title ?? '').trim();

  if (isBlank(isbn) || isBlank(title)) {
    return null;
  }

  const authors = trimAuthors(values.authors);
  const publishedYear = yearValue(values.publishedYear);
  const publisher = (values.publisher ?? '').trim();

  return {
    isbn,
    title,
    authors,
    ...(publishedYear !== undefined ? { publishedYear } : {}),
    ...(publisher !== '' ? { publisher } : {}),
  };
}

function sameAuthors(snapshot: string[], current: string[]): boolean {
  return (
    snapshot.length === current.length &&
    snapshot.every((author, index) => author === current[index])
  );
}

/** La comprobación deja de valer en cuanto cambia cualquiera de los datos enviados. */
export function isCheckStale(snapshot: IsbnValidateRequest, values: BookFormValues): boolean {
  const currentYear = yearValue(values.publishedYear) ?? null;

  return (
    isbnSignature(snapshot.isbn) !== isbnSignature(values.isbn) ||
    snapshot.title.trim() !== (values.title ?? '').trim() ||
    !sameAuthors(snapshot.authors, trimAuthors(values.authors)) ||
    (snapshot.publishedYear ?? null) !== currentYear ||
    (snapshot.publisher ?? '') !== (values.publisher ?? '').trim()
  );
}

export interface IsbnCheck {
  /** Datos exactos que se enviaron: sirven para detectar resultados obsoletos. */
  snapshot: IsbnValidateRequest | null;
  response: IsbnValidateResponse | null;
  error: Error | null;
  isChecking: boolean;
  check: (request: IsbnValidateRequest) => Promise<IsbnValidateResponse>;
  reset: () => void;
}

/**
 * Comprobación de ISBN como mutación explícita: una petición por acción, sin
 * reintentos automáticos y sin consultar a los proveedores desde el navegador.
 */
export function useIsbnCheck(): IsbnCheck {
  const [snapshot, setSnapshot] = useState<IsbnValidateRequest | null>(null);
  const [response, setResponse] = useState<IsbnValidateResponse | null>(null);
  const mutation = useMutation({
    mutationFn: (request: IsbnValidateRequest) => validateIsbn(request),
  });

  const check = async (request: IsbnValidateRequest) => {
    setSnapshot(request);
    setResponse(null);

    const result = await mutation.mutateAsync(request);
    setResponse(result);

    return result;
  };

  const reset = () => {
    setSnapshot(null);
    setResponse(null);
    mutation.reset();
  };

  return {
    snapshot,
    response,
    error: mutation.error,
    isChecking: mutation.isPending,
    check,
    reset,
  };
}
