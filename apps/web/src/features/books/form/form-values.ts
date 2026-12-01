import { bookCreateRequestSchema, type Book } from '@bookvault/shared';
import type { z } from 'zod';

import type { FieldIssue } from '../../../lib/api-error';

/** El esquema compartido es la única fuente del modelo del formulario. */
export const bookFormSchema = bookCreateRequestSchema;

/**
 * Valores de entrada del formulario. Las cadenas vacías son válidas en los
 * inputs y el resolver las transforma al tipo de salida del contrato.
 */
export type BookFormValues = z.input<typeof bookFormSchema>;

export function emptyFormValues(): BookFormValues {
  return {
    title: '',
    authors: [],
    synopsis: '',
    isbn: '',
    publisher: '',
    coverUrl: '',
  };
}

export function formValuesFromBook(book: Book): BookFormValues {
  return {
    title: book.title,
    authors: [...book.authors],
    synopsis: book.synopsis ?? '',
    isbn: book.isbn13 ?? '',
    ...(book.publishedYear !== undefined ? { publishedYear: book.publishedYear } : {}),
    publisher: book.publisher ?? '',
    coverUrl: book.coverUrl ?? '',
    ...(book.noIsbnReason ? { noIsbnReason: book.noIsbnReason } : {}),
  };
}

export interface FormIssue {
  path: string;
  message: string;
}

/**
 * Traduce las rutas de los issues del contrato a campos del formulario. El
 * motivo de ausencia pertenece al grupo de motivos; con el interruptor apagado
 * se presenta junto al ISBN como una petición de identificador.
 */
export function mapContractIssues(issues: FieldIssue[], noIsbn: boolean): FormIssue[] {
  return issues.map((issue) => {
    if (issue.path === 'noIsbnReason') {
      return noIsbn
        ? { path: 'noIsbn', message: issue.message }
        : { path: 'isbn', message: 'Indica un ISBN o marca que no tiene ISBN.' };
    }

    return { path: issue.path, message: issue.message };
  });
}
