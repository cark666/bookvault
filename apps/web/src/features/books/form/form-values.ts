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

/**
 * Hay cambios sin guardar si react-hook-form está sucio o si el interruptor de
 * ISBN cambió. El interruptor vive fuera del formulario y no marca `isDirty`.
 */
export function hasUnsavedChanges(
  isDirty: boolean,
  noIsbn: boolean,
  initialNoIsbn: boolean,
): boolean {
  return isDirty || noIsbn !== initialNoIsbn;
}

/** Un texto vacío o solo con espacios no cuenta como dato escrito. */
export function isBlank(value: string | undefined): boolean {
  return (value ?? '').trim() === '';
}

/** Autorías listas para el contrato: recortadas y sin entradas vacías. */
export function trimAuthors(authors: string[] | undefined): string[] {
  return (authors ?? []).map((author) => author.trim()).filter((author) => author !== '');
}

/** El input de año puede contener texto en tiempo de ejecución; solo vale un entero. */
export function yearValue(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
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
