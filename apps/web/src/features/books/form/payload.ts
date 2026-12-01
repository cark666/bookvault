import type { Book, BookUpdateRequest } from '@bookvault/shared';

import type { BookFormValues } from './form-values';

function text(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';

  return trimmed === '' ? null : trimmed;
}

function normalizeAuthors(authors: string[] | undefined): string[] {
  return (authors ?? []).map((author) => author.trim()).filter((author) => author !== '');
}

/**
 * Diff de la edición: solo campos modificados, `null` para vaciar opcionales y
 * `isbn: null` junto al motivo cuando se quita el ISBN (lo exige el contrato).
 * Devuelve `null` si no hay cambios y no debe enviarse ningún PATCH.
 */
export function toUpdateRequest(
  initialBook: Book,
  values: BookFormValues,
): BookUpdateRequest | null {
  const update: BookUpdateRequest = {};

  const title = text(values.title);

  if (title !== null && title !== initialBook.title) {
    update.title = title;
  }

  const authors = normalizeAuthors(values.authors);

  if (JSON.stringify(authors) !== JSON.stringify(initialBook.authors)) {
    update.authors = authors;
  }

  const synopsis = text(values.synopsis);

  if (synopsis !== (initialBook.synopsis ?? null)) {
    update.synopsis = synopsis;
  }

  const publisher = text(values.publisher);

  if (publisher !== (initialBook.publisher ?? null)) {
    update.publisher = publisher;
  }

  const coverUrl = text(values.coverUrl);

  if (coverUrl !== (initialBook.coverUrl ?? null)) {
    update.coverUrl = coverUrl;
  }

  const publishedYear = values.publishedYear ?? null;

  if (publishedYear !== (initialBook.publishedYear ?? null)) {
    update.publishedYear = publishedYear;
  }

  const initialIsbn = initialBook.isbn13 ?? null;
  const nextIsbn = text(values.isbn);
  const initialReason = initialBook.noIsbnReason ?? null;
  const nextReason = values.noIsbnReason ?? null;

  if (nextIsbn !== initialIsbn) {
    if (nextIsbn === null) {
      update.isbn = null;

      if (nextReason) {
        update.noIsbnReason = nextReason;
      }
    } else {
      update.isbn = nextIsbn;

      if (initialReason) {
        update.noIsbnReason = null;
      }
    }
  } else if (nextReason !== initialReason && nextIsbn === null) {
    update.isbn = null;

    if (nextReason) {
      update.noIsbnReason = nextReason;
    }
  }

  return Object.keys(update).length > 0 ? update : null;
}
