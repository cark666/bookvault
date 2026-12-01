import {
  BOOK_MAX_SEARCH_LENGTH,
  type BookListQuery,
  type BookSort,
  type BookSummary,
  type SavedValidationStatus,
} from '@bookvault/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import { Button, buttonClassName } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { Skeleton } from '../../../components/ui/skeleton';
import { messageForApiError } from '../../../lib/api-error';
import { formatCount } from '../../../lib/format';
import { useDocumentTitle } from '../../../lib/use-document-title';
import { useBooks } from '../use-books';
import { BookRow } from './book-row';
import {
  hasActiveFilters,
  normalizePageAfterResponse,
  pageAfterDelete,
  parseListSearchParams,
  toListSearchParams,
} from './list-query';
import { ListControls } from './list-controls';
import { Pagination } from './pagination';
import styles from './list-page.module.css';

const SKELETON_ROWS = 8;

/** Mensaje breve que llega con la navegación, p. ej. tras borrar desde la ficha. */
function flashOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('flash' in state)) {
    return undefined;
  }

  const flash = (state as { flash?: unknown }).flash;

  return typeof flash === 'string' ? flash : undefined;
}

function ListSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Cargando biblioteca…</span>
      <ul className={styles.list} aria-hidden="true">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <li key={index} className={styles.skeletonRow}>
            <Skeleton className={styles.skeletonCover} />
            <span className={styles.skeletonText}>
              <Skeleton className={styles.skeletonTitle} />
              <Skeleton className={styles.skeletonLine} />
            </span>
            <Skeleton className={styles.skeletonBadge} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ListPage() {
  useDocumentTitle('Tu biblioteca');

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const query = useMemo(() => parseListSearchParams(searchParams), [searchParams]);
  const [searchInput, setSearchInput] = useState(query.q ?? '');
  const [announcement, setAnnouncement] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { data, error, isPending, isError, isFetching, refetch } = useBooks(query);

  const applyQuery = useCallback(
    (changes: Partial<BookListQuery>, replace = false) => {
      const next = toListSearchParams({ ...query, ...changes });
      setSearchParams(next, { replace });
    },
    [query, setSearchParams],
  );

  // La URL es la fuente de verdad: el campo sigue a atrás/adelante.
  useEffect(() => {
    setSearchInput(query.q ?? '');
  }, [query.q]);

  // Anuncia y consume un mensaje que llegue con la navegación (borrado en la ficha).
  useEffect(() => {
    const flash = flashOf(location.state);

    if (!flash) {
      return;
    }

    setAnnouncement(flash);
    navigate(
      { pathname: location.pathname, search: location.search },
      { replace: true, state: null },
    );
  }, [location, navigate]);

  // Descarta parámetros inválidos o redundantes sin añadir entradas al historial.
  useEffect(() => {
    const canonical = toListSearchParams(query).toString();

    if (canonical !== searchParams.toString()) {
      setSearchParams(canonical, { replace: true });
    }
  }, [query, searchParams, setSearchParams]);

  // Si la página pedida ya no existe, se corrige a la última disponible.
  useEffect(() => {
    if (!data) {
      return;
    }

    const normalized = normalizePageAfterResponse(data.meta, query.page);

    if (normalized !== query.page) {
      applyQuery({ page: normalized }, true);
    }
  }, [data, query.page, applyQuery]);

  const submitSearch = () => {
    const term = searchInput.trim();
    applyQuery({
      q: term === '' ? undefined : term.slice(0, BOOK_MAX_SEARCH_LENGTH),
      page: 1,
    });
  };

  const changeStatus = (status: SavedValidationStatus | undefined) => {
    applyQuery({ status, page: 1 });
  };

  const changeSort = (sort: BookSort) => {
    applyQuery({ sort, page: 1 });
  };

  const clearFilters = () => {
    setSearchInput('');
    applyQuery({ q: undefined, status: undefined, page: 1 });
  };

  const handleDeleted = (book: BookSummary) => {
    setAnnouncement(`Libro eliminado: ${book.title}`);

    if (!data) {
      return;
    }

    const nextPage = pageAfterDelete(data.meta, data.meta.page, true);

    if (nextPage !== query.page) {
      applyQuery({ page: nextPage }, true);
    }
  };

  const activeFilters = hasActiveFilters(query);
  const total = data?.meta.total ?? 0;
  const showEmpty = !isPending && !isError && data !== undefined && total === 0 && !activeFilters;
  const showNoResults =
    !isPending && !isError && data !== undefined && total === 0 && activeFilters;
  const showList = !isPending && !isError && data !== undefined && total > 0;

  return (
    <section
      className={styles.page}
      aria-labelledby="library-title"
      aria-busy={isPending || isFetching}
    >
      <header className={styles.header}>
        <div className={styles.halo} aria-hidden="true" />
        <h1 id="library-title" className={styles.title}>
          Tu biblioteca
        </h1>
        <p className={styles.subtitle}>
          Cada libro, con su ISBN comprobado y su estado a la vista.
        </p>
        <div className={styles.headerActions}>
          <Link to="/books/new" className={buttonClassName('primary')}>
            Añadir libro
          </Link>
          <Button variant="secondary" onClick={() => searchInputRef.current?.focus()}>
            Buscar en el catálogo
          </Button>
        </div>
      </header>

      <ListControls
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        onSearchSubmit={submitSearch}
        status={query.status}
        onStatusChange={changeStatus}
        sort={query.sort}
        onSortChange={changeSort}
        showClear={activeFilters}
        onClear={clearFilters}
        searchInputRef={searchInputRef}
      />

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {isPending ? <ListSkeleton /> : null}

      {isError ? (
        <ErrorState
          title="No se pudo cargar la biblioteca."
          description={messageForApiError(error)}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}

      {showEmpty ? (
        <EmptyState
          title="Tu biblioteca está vacía"
          description="Añade el primer libro para empezar a comprobar ISBN."
          action={
            <Link to="/books/new" className={buttonClassName('primary')}>
              Añadir el primer libro
            </Link>
          }
        />
      ) : null}

      {showNoResults ? (
        <EmptyState
          title="No hay libros que coincidan"
          description="Prueba con otra búsqueda o quita los filtros."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Limpiar búsqueda
            </Button>
          }
        />
      ) : null}

      {showList ? (
        <>
          <p className={styles.count}>
            {formatCount(
              {
                from: (data.meta.page - 1) * data.meta.limit + 1,
                to: Math.min(data.meta.page * data.meta.limit, data.meta.total),
              },
              data.meta.total,
            )}
          </p>
          <ul className={styles.list}>
            {data.data.map((book) => (
              <BookRow key={book.id} book={book} onDeleted={handleDeleted} />
            ))}
          </ul>
          <Pagination
            meta={data.meta}
            onPageChange={(page) => applyQuery({ page })}
            disabled={isFetching}
          />
        </>
      ) : null}
    </section>
  );
}
