import type { Book, BookCreateRequest, BookListQuery, BookUpdateRequest } from '@bookvault/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '../../lib/api-error';
import { bookKeys } from '../../lib/query-keys';
import { createBook, deleteBook, getBook, listBooks, updateBook } from './books.api';

/** Listado paginado; mantiene la página anterior mientras carga la siguiente. */
export function useBooks(query: BookListQuery) {
  return useQuery({
    queryKey: bookKeys.list(query),
    queryFn: ({ signal }) => listBooks(query, { signal }),
    placeholderData: keepPreviousData,
  });
}

/** Ficha por id; con `null` no se hace ninguna petición. */
export function useBook(id: string | null) {
  return useQuery({
    queryKey: bookKeys.detail(id ?? ''),
    queryFn: ({ signal }) => {
      if (id === null) {
        throw new Error('Se requiere un id de libro');
      }

      return getBook(id, { signal });
    },
    enabled: id !== null,
  });
}

/** Alta: guarda la ficha recién creada y marca los listados como obsoletos. */
export function useCreateBook() {
  const queryClient = useQueryClient();

  const remember = (book: Book) => {
    queryClient.setQueryData(bookKeys.detail(book.id), book);
    void queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
  };

  return useMutation({
    mutationFn: (request: BookCreateRequest) => createBook(request),
    onSuccess: remember,
  });
}

/** Edición parcial: mismo tratamiento de caché que el alta. */
export function useUpdateBook() {
  const queryClient = useQueryClient();

  const remember = (book: Book) => {
    queryClient.setQueryData(bookKeys.detail(book.id), book);
    void queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
  };

  return useMutation({
    mutationFn: ({ id, request }: { id: string; request: BookUpdateRequest }) =>
      updateBook(id, request),
    onSuccess: remember,
  });
}

/** Borrado permanente; invalida los listados y descarta la ficha en caché. */
export function useDeleteBook() {  const queryClient = useQueryClient();

  const forget = (id: string) => {
    queryClient.removeQueries({ queryKey: bookKeys.detail(id) });
    void queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
  };

  return useMutation({
    mutationFn: (id: string) => deleteBook(id),
    onSuccess: (_result, id) => {
      forget(id);
    },
    onError: (error, id) => {
      if (error instanceof ApiError && error.code === 'book_not_found') {
        forget(id);
      }
    },
  });
}
